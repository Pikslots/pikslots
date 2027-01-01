import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable } from '@nestjs/common';
import {
  Class,
  ClassNotFoundError,
  EditClassCommand,
  EditClassUseCase,
  err,
  IClassGroupRepository,
  IClassRepository,
  InfrastructureError,
  ok,
  Result,
} from '@pikslots/domain';
import type {
  ClassGroupRepository,
  SyncClassClassGroupsEvent,
  UnauthorizedError,
  ValidationError,
} from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';
import {
  IPikslotS3Service,
  type PikslotS3Service,
} from '../../../shared/s3/s3.service';
import { acceptImageKeys } from '../../../shared/s3/image.key.guard';
import { Queue } from 'bullmq';
import {
  PIKSLOT_EVENTS,
  SYNC_ASSIGNMENTS_QUEUE,
} from '../../../shared/queue/jobs/pikslot.events';

import type { ClassRepository } from '@pikslots/domain';

const UNAUTHORIZED_ERROR: UnauthorizedError = {
  kind: 'unauthorized',
  message: 'Can not edit class : unauthorized!!!',
  timestamp: new Date(),
};

const CLASS_GROUP_NOT_IN_BUSINESS_ERROR: ValidationError = {
  kind: 'validation',
  message: 'Every class group must belong to the same business',
  timestamp: new Date(),
};

@Injectable()
export class EditClassUseCaseImpl implements EditClassUseCase {
  constructor(
    @Inject(IClassRepository)
    private readonly classRepository: ClassRepository,
    private readonly securityContext: SecurityContext,
    @InjectQueue(SYNC_ASSIGNMENTS_QUEUE)
    private readonly classGroupAssignmentQueue: Queue<
      SyncClassClassGroupsEvent,
      void,
      typeof PIKSLOT_EVENTS.CLASS_GROUP_ASSIGNMENT.SYNC_CLASS_CLASS_GROUPS
    >,
    @Inject(IClassGroupRepository)
    private readonly classGroupRepository: ClassGroupRepository,
    @Inject(IPikslotS3Service) private readonly s3Service: PikslotS3Service,
  ) {}

  async execute(
    command: EditClassCommand,
  ): Promise<
    Result<
      void,
      | ClassNotFoundError
      | UnauthorizedError
      | ValidationError
      | InfrastructureError
    >
  > {
    const callerRole = this.securityContext.role;

    if (!Class.canEditClass(callerRole, true)) return err(UNAUTHORIZED_ERROR); // a role that can never edit is refused before the lookup, so it learns nothing about which ids exist

    const found = await this.classRepository.findById(command.id);

    if (!found.ok) return err(found.error);

    if (!found.value) {
      return err({
        kind: 'class_not_found',
        message: `Class not found by id: ${command.id}`,
        timestamp: new Date(),
        by: 'id',
        value: command.id,
      } satisfies ClassNotFoundError);
    }

    const businessId = found.value.businessId; // the stored business decides access, never the one in the request
    const isPartOfSameBusiness = this.securityContext.businessId === businessId;

    if (!Class.canEditClass(callerRole, isPartOfSameBusiness))
      return err(UNAUTHORIZED_ERROR);

    const groupsBelong = await this.classGroupRepository.allBelongToBusiness(
      command.associatedClassGroupIds,
      businessId,
    );

    if (!groupsBelong.ok) return err(groupsBelong.error);

    if (!groupsBelong.value) return err(CLASS_GROUP_NOT_IN_BUSINESS_ERROR);

    const images = acceptImageKeys(
      command.imagesUrls,
      found.value.images,
      {
        businessId,
        purpose: 'class_image',
        uploaderId: this.securityContext.userId,
      },
      (value) => this.s3Service.extractKeyFromUrl(value),
    );

    if (!images.ok) return err(images.error);

    const updated = found.value.update({
      title: command.title,
      description: command.description ?? '', // optional in the request
      imagesUrls: images.value,
      durationInMins: command.durationInMins,
      seats: command.seats,
      cost: command.cost,
      isHiddenFromBookingPage: command.isHiddenFromBookingPage,
      colorCode: command.colorCode,
      updatedBy: command.updatedBy,
    });

    const saved = await this.classRepository.update(updated);

    if (!saved.ok) return err(saved.error);

    // Sync class group assignments (always fire so removals are processed)
    await this.classGroupAssignmentQueue.add(
      PIKSLOT_EVENTS.CLASS_GROUP_ASSIGNMENT.SYNC_CLASS_CLASS_GROUPS,
      {
        classId: command.id,
        classGroupIds: command.associatedClassGroupIds,
        businessId,
        assignedBy: command.updatedBy,
        updatedAt: updated.updatedAt.toISOString(),
      },
    );

    return ok(undefined);
  }
}

import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable } from '@nestjs/common';
import {
  Class,
  err,
  IClassGroupRepository,
  IClassRepository,
  InfrastructureError,
  ok,
  RegisterClassCommand,
  RegisterClassUseCase,
  Result,
} from '@pikslots/domain';
import type {
  SyncClassClassGroupsEvent,
  UnauthorizedError,
  ValidationError,
  ClassGroupRepository,
  ClassRepository,
} from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';
import {
  IPikslotS3Service,
  type PikslotS3Service,
} from '../../../shared/s3/s3.service';
import { acceptImageKeys } from '../../../shared/s3/image.key.guard';
import { v7 as uuidv7 } from 'uuid';
import { Queue } from 'bullmq';
import {
  PIKSLOT_EVENTS,
  SYNC_ASSIGNMENTS_QUEUE,
} from '../../../shared/queue/jobs/pikslot.events';

const UNAUTHORIZED_ERROR: UnauthorizedError = {
  kind: 'unauthorized',
  message: 'Can not register class : unauthorized!!!',
  timestamp: new Date(),
};

const CLASS_GROUP_NOT_IN_BUSINESS_ERROR: ValidationError = {
  kind: 'validation',
  message: 'Every class group must belong to the same business',
  timestamp: new Date(),
};

@Injectable()
export class RegisterClassUseCaseImpl implements RegisterClassUseCase {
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
    command: RegisterClassCommand,
  ): Promise<
    Result<Class, UnauthorizedError | ValidationError | InfrastructureError>
  > {
    const callerRole = this.securityContext.role;
    const callerBusinessId = this.securityContext.businessId;
    const isPartOfSameBusiness = callerBusinessId === command.businessId;

    if (!Class.canRegisterClass(callerRole, isPartOfSameBusiness))
      return err(UNAUTHORIZED_ERROR);

    const groupsBelong = await this.classGroupRepository.allBelongToBusiness(
      command.associatedClassGroupIds,
      command.businessId,
    );

    if (!groupsBelong.ok) return err(groupsBelong.error);

    if (!groupsBelong.value) return err(CLASS_GROUP_NOT_IN_BUSINESS_ERROR);

    const images = acceptImageKeys(
      command.imagesUrls,
      [],
      {
        businessId: command.businessId,
        purpose: 'class_image',
        uploaderId: this.securityContext.userId,
      },
      (value) => this.s3Service.extractKeyFromUrl(value),
    );

    if (!images.ok) return err(images.error);

    const cls = Class.create({
      id: uuidv7(),
      title: command.title,
      description: command.description ?? '', // optional in the request
      imagesUrls: images.value,
      durationInMins: command.durationInMins,
      seats: command.seats,
      cost: command.cost,
      isHiddenFromBookingPage: command.isHiddenFromBookingPage,
      colorCode: command.colorCode,
      businessId: command.businessId,
      createdBy: command.createdBy,
    });

    const saved = await this.classRepository.save(cls);
    if (!saved.ok) return err(saved.error);

    if (command.associatedClassGroupIds.length > 0) {
      // (single) class --> sync --> class groups (multiple)
      await this.classGroupAssignmentQueue.add(
        PIKSLOT_EVENTS.CLASS_GROUP_ASSIGNMENT.SYNC_CLASS_CLASS_GROUPS,
        {
          classId: cls.id,
          classGroupIds: command.associatedClassGroupIds,
          businessId: command.businessId,
          assignedBy: command.createdBy,
          updatedAt: cls.updatedAt.toISOString(),
        },
      );
    }

    return ok(cls);
  }
}

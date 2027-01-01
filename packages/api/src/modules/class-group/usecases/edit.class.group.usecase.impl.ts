import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable } from '@nestjs/common';
import {
  err,
  ok,
  IClassGroupRepository,
  IClassRepository,
  InfrastructureError,
  Result,
  ClassGroup,
  ClassGroupAlreadyExistsInBusinessError,
  ClassGroupNotFoundError,
} from '@pikslots/domain';
import type {
  SyncClassGroupClassesEvent,
  EditClassGroupCommand,
  EditClassGroupUseCase,
  ClassGroupRepository,
  ClassRepository,
  UnauthorizedError,
  ValidationError,
} from '@pikslots/domain';
import { Queue } from 'bullmq';
import {
  PIKSLOT_EVENTS,
  SYNC_ASSIGNMENTS_QUEUE,
} from '../../../shared/queue/jobs/pikslot.events';
import { SecurityContext } from '../../../shared/security/context/security.context';

const UNAUTHORIZED_ERROR: UnauthorizedError = {
  kind: 'unauthorized',
  message: 'Can not edit class group : unauthorized!!!',
  timestamp: new Date(),
};

const CLASS_NOT_IN_BUSINESS_ERROR: ValidationError = {
  kind: 'validation',
  message: 'Every class in the group must belong to the same business',
  timestamp: new Date(),
};

@Injectable()
export class EditClassGroupUseCaseImpl implements EditClassGroupUseCase {
  constructor(
    @Inject(IClassGroupRepository)
    private readonly classGroupRepository: ClassGroupRepository,
    @InjectQueue(SYNC_ASSIGNMENTS_QUEUE)
    private readonly classGroupAssignmentQueue: Queue<
      SyncClassGroupClassesEvent,
      void,
      typeof PIKSLOT_EVENTS.CLASS_GROUP_ASSIGNMENT.SYNC_CLASS_GROUP_CLASSES
    >,
    private readonly securityContext: SecurityContext,
    @Inject(IClassRepository)
    private readonly classRepository: ClassRepository,
  ) {}

  async execute(
    command: EditClassGroupCommand,
  ): Promise<
    Result<
      void,
      | ClassGroupNotFoundError
      | ClassGroupAlreadyExistsInBusinessError
      | UnauthorizedError
      | ValidationError
      | InfrastructureError
    >
  > {
    // 1. Load existing group
    const found = await this.classGroupRepository.findById(
      command.classGroupId,
    );
    if (!found.ok) return err(found.error);
    if (!found.value) {
      return err<ClassGroupNotFoundError>({
        kind: 'class_group_not_found',
        by: 'id',
        value: command.classGroupId,
        message: `Class group not found against ${command.classGroupId}`,
        timestamp: new Date(),
      });
    }

    // 2. Authorise against the group's own business, never the one in the request
    const businessId = found.value.businessId;
    const isPartOfSameBusiness = this.securityContext.businessId === businessId;

    if (
      !ClassGroup.canEditClassGroup(
        this.securityContext.role,
        isPartOfSameBusiness,
      )
    )
      return err(UNAUTHORIZED_ERROR);

    const classesBelong = await this.classRepository.allBelongToBusiness(
      command.classIds,
      businessId,
    );
    if (!classesBelong.ok) return err(classesBelong.error);
    if (!classesBelong.value) return err(CLASS_NOT_IN_BUSINESS_ERROR);

    // 3. Rename if name changed — check uniqueness first
    let group = found.value;
    if (group.name !== command.name) {
      const nameExists = await this.classGroupRepository.existsByName(
        command.name,
        businessId,
      );
      if (!nameExists.ok) return err(nameExists.error);
      if (nameExists.value) {
        return err<ClassGroupAlreadyExistsInBusinessError>({
          kind: 'class_group_already_exists',
          name: command.name,
          businessId,
          message: `A class group named '${command.name}' already exists for this business`,
          timestamp: new Date(),
        });
      }
      group = group.rename(command.name, command.updatedBy);
      const updated = await this.classGroupRepository.update(group);
      if (!updated.ok) return err(updated.error);
    }

    // 4. Fire event to sync class assignments (always fire so removals are processed)
    await this.classGroupAssignmentQueue.add(
      PIKSLOT_EVENTS.CLASS_GROUP_ASSIGNMENT.SYNC_CLASS_GROUP_CLASSES,
      {
        classGroupId: command.classGroupId,
        classIds: command.classIds,
        businessId,
        assignedBy: command.updatedBy,
        updatedAt: group.updatedAt.toISOString(),
      },
    );

    return ok(undefined);
  }
}

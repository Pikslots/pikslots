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
} from '@pikslots/domain';
import type {
  SyncClassGroupClassesEvent,
  RegisterClassGroupCommand,
  RegisterClassGroupUseCase,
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
import { v7 as uuidv7 } from 'uuid';

const UNAUTHORIZED_ERROR: UnauthorizedError = {
  kind: 'unauthorized',
  message: 'Can not register class group : unauthorized!!!',
  timestamp: new Date(),
};

const CLASS_NOT_IN_BUSINESS_ERROR: ValidationError = {
  kind: 'validation',
  message: 'Every class in the group must belong to the same business',
  timestamp: new Date(),
};

@Injectable()
export class RegisterClassGroupUseCaseImpl implements RegisterClassGroupUseCase {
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
    command: RegisterClassGroupCommand,
  ): Promise<
    Result<
      { message: 'success' },
      | ClassGroupAlreadyExistsInBusinessError
      | UnauthorizedError
      | ValidationError
      | InfrastructureError
    >
  > {
    const isPartOfSameBusiness =
      this.securityContext.businessId === command.businessId;

    if (
      !ClassGroup.canCreateNewClassGroup(
        this.securityContext.role,
        isPartOfSameBusiness,
      )
    )
      return err(UNAUTHORIZED_ERROR);

    const classesBelong = await this.classRepository.allBelongToBusiness(
      command.associatedClasses,
      command.businessId,
    );
    if (!classesBelong.ok) return err(classesBelong.error);
    if (!classesBelong.value) return err(CLASS_NOT_IN_BUSINESS_ERROR);

    const nameExists = await this.classGroupRepository.existsByName(
      command.name,
      command.businessId,
    );

    if (!nameExists.ok) return err(nameExists.error);
    if (nameExists.value) {
      return err<ClassGroupAlreadyExistsInBusinessError>({
        kind: 'class_group_already_exists',
        name: command.name,
        businessId: command.businessId,
        message: `A class group named '${command.name}' already exists for this business`,
        timestamp: new Date(),
      });
    }

    const group = ClassGroup.create({
      id: uuidv7(),
      name: command.name,
      businessId: command.businessId,
      createdBy: command.createdBy,
    });

    const saved = await this.classGroupRepository.save(group);
    if (!saved.ok) return err(saved.error);

    if (command.associatedClasses.length > 0) {
      // (single) class group --> assign to --> classes (multiple)
      await this.classGroupAssignmentQueue.add(
        PIKSLOT_EVENTS.CLASS_GROUP_ASSIGNMENT.SYNC_CLASS_GROUP_CLASSES,
        {
          classGroupId: group.id,
          classIds: command.associatedClasses,
          businessId: command.businessId,
          assignedBy: command.createdBy,
          updatedAt: group.updatedAt.toISOString(),
        },
      );
    }

    return ok({ message: 'success' });
  }
}

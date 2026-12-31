import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable } from '@nestjs/common';
import {
  err,
  ok,
  IServiceGroupRepository,
  IServiceRepository,
  InfrastructureError,
  Result,
  ServiceGroup,
  ServiceGroupAlreadyExistsInBusinessError,
} from '@pikslots/domain';
import type {
  SyncServiceGroupServicesEvent,
  RegisterServiceGroupCommand,
  RegisterServiceGroupUseCase,
  ServiceGroupRepository,
  ServiceRepository,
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
  message: 'Can not register service group : unauthorized!!!',
  timestamp: new Date(),
};

const SERVICE_NOT_IN_BUSINESS_ERROR: ValidationError = {
  kind: 'validation',
  message: 'Every service in the group must belong to the same business',
  timestamp: new Date(),
};

@Injectable()
export class RegisterServiceGroupUseCaseImpl implements RegisterServiceGroupUseCase {
  constructor(
    @Inject(IServiceGroupRepository)
    private readonly serviceGroupRepository: ServiceGroupRepository,
    @InjectQueue(SYNC_ASSIGNMENTS_QUEUE)
    private readonly serviceGroupAssignmentQueue: Queue<
      SyncServiceGroupServicesEvent,
      void,
      typeof PIKSLOT_EVENTS.SERVICE_GROUP_ASSIGNMENT.SYNC_SERVICE_GROUP_SERVICES
    >,
    private readonly securityContext: SecurityContext,
    @Inject(IServiceRepository)
    private readonly serviceRepository: ServiceRepository,
  ) {}

  async execute(
    command: RegisterServiceGroupCommand,
  ): Promise<
    Result<
      { message: 'success' },
      | ServiceGroupAlreadyExistsInBusinessError
      | UnauthorizedError
      | ValidationError
      | InfrastructureError
    >
  > {
    const isPartOfSameBusiness =
      this.securityContext.businessId === command.businessId;

    if (
      !ServiceGroup.canCreateNewServiceGroup(
        this.securityContext.role,
        isPartOfSameBusiness,
      )
    )
      return err(UNAUTHORIZED_ERROR);

    const servicesBelong = await this.serviceRepository.allBelongToBusiness(
      command.associatedServices,
      command.businessId,
    );
    if (!servicesBelong.ok) return err(servicesBelong.error);
    if (!servicesBelong.value) return err(SERVICE_NOT_IN_BUSINESS_ERROR);

    const nameExists = await this.serviceGroupRepository.existsByName(
      command.name,
      command.businessId,
    );

    if (!nameExists.ok) return err(nameExists.error);
    if (nameExists.value) {
      return err<ServiceGroupAlreadyExistsInBusinessError>({
        kind: 'service_group_already_exists',
        name: command.name,
        businessId: command.businessId,
        message: `A service group named '${command.name}' already exists for this business`,
        timestamp: new Date(),
      });
    }

    const group = ServiceGroup.create({
      id: uuidv7(),
      name: command.name,
      businessId: command.businessId,
      createdBy: command.createdBy,
    });

    const saved = await this.serviceGroupRepository.save(group);
    if (!saved.ok) return err(saved.error);

    if (command.associatedServices.length > 0) {
      // (single) service group --> assign to --> services (multiple)
      await this.serviceGroupAssignmentQueue.add(
        PIKSLOT_EVENTS.SERVICE_GROUP_ASSIGNMENT.SYNC_SERVICE_GROUP_SERVICES,
        {
          serviceGroupId: group.id,
          serviceIds: command.associatedServices,
          businessId: command.businessId,
          assignedBy: command.createdBy,
          updatedAt: group.updatedAt.toISOString(),
        },
      );
    }

    return ok({ message: 'success' });
  }
}

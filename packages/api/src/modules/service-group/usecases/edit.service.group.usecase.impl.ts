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
  ServiceGroupNotFoundError,
} from '@pikslots/domain';
import type {
  SyncServiceGroupServicesEvent,
  EditServiceGroupCommand,
  EditServiceGroupUseCase,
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

const UNAUTHORIZED_ERROR: UnauthorizedError = {
  kind: 'unauthorized',
  message: 'Can not edit service group : unauthorized!!!',
  timestamp: new Date(),
};

const SERVICE_NOT_IN_BUSINESS_ERROR: ValidationError = {
  kind: 'validation',
  message: 'Every service in the group must belong to the same business',
  timestamp: new Date(),
};

@Injectable()
export class EditServiceGroupUseCaseImpl implements EditServiceGroupUseCase {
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
    command: EditServiceGroupCommand,
  ): Promise<
    Result<
      void,
      | ServiceGroupNotFoundError
      | ServiceGroupAlreadyExistsInBusinessError
      | UnauthorizedError
      | ValidationError
      | InfrastructureError
    >
  > {
    // 1. Load existing group
    const found = await this.serviceGroupRepository.findById(
      command.serviceGroupId,
    );
    if (!found.ok) return err(found.error);
    if (!found.value) {
      return err<ServiceGroupNotFoundError>({
        kind: 'service_group_not_found',
        by: 'id',
        value: command.serviceGroupId,
        message: `Service group not found against ${command.serviceGroupId}`,
        timestamp: new Date(),
      });
    }

    // 2. Authorise against the group's own business, never the one in the request
    const businessId = found.value.businessId;
    const isPartOfSameBusiness = this.securityContext.businessId === businessId;

    if (
      !ServiceGroup.canEditServiceGroup(
        this.securityContext.role,
        isPartOfSameBusiness,
      )
    )
      return err(UNAUTHORIZED_ERROR);

    const servicesBelong = await this.serviceRepository.allBelongToBusiness(
      command.serviceIds,
      businessId,
    );
    if (!servicesBelong.ok) return err(servicesBelong.error);
    if (!servicesBelong.value) return err(SERVICE_NOT_IN_BUSINESS_ERROR);

    // 3. Rename if name changed — check uniqueness first
    let group = found.value;
    if (group.name !== command.name) {
      const nameExists = await this.serviceGroupRepository.existsByName(
        command.name,
        businessId,
      );
      if (!nameExists.ok) return err(nameExists.error);
      if (nameExists.value) {
        return err<ServiceGroupAlreadyExistsInBusinessError>({
          kind: 'service_group_already_exists',
          name: command.name,
          businessId,
          message: `A service group named '${command.name}' already exists for this business`,
          timestamp: new Date(),
        });
      }
      group = group.rename(command.name, command.updatedBy);
      const updated = await this.serviceGroupRepository.update(group);
      if (!updated.ok) return err(updated.error);
    }

    // 4. Fire event to sync service assignments (always fire so removals are processed)
    await this.serviceGroupAssignmentQueue.add(
      PIKSLOT_EVENTS.SERVICE_GROUP_ASSIGNMENT.SYNC_SERVICE_GROUP_SERVICES,
      {
        serviceGroupId: command.serviceGroupId,
        serviceIds: command.serviceIds,
        businessId,
        assignedBy: command.updatedBy,
        updatedAt: group.updatedAt.toISOString(),
      },
    );

    return ok(undefined);
  }
}

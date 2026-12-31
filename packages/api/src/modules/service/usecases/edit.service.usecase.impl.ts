import { Inject, Injectable } from '@nestjs/common';
import {
  err,
  InfrastructureError,
  IServiceGroupRepository,
  IServiceRepository,
  IUserRepository,
  ok,
  EditServiceCommand,
  EditServiceUseCase,
  Result,
  Service,
  ServiceAlreadyExistsError,
} from '@pikslots/domain';
import type {
  SyncServiceServiceGroupsEvent,
  SyncServiceToUsersEvent,
  ServiceGroupRepository,
  ServiceRepository,
  ServiceNotFoundError,
  UserRepository,
  UnauthorizedError,
  ValidationError,
} from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { acceptImageKey } from '../../../shared/s3/image.key.guard';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import {
  PIKSLOT_EVENTS,
  SYNC_ASSIGNMENTS_QUEUE,
} from '../../../shared/queue/jobs/pikslot.events';
import {
  IPikslotS3Service,
  type PikslotS3Service,
} from '../../../shared/s3/s3.service';
import { checkServiceReferences } from '../service.references';

const UNAUTHORIZED_ERROR: UnauthorizedError = {
  kind: 'unauthorized',
  message: 'Can not edit service : unauthorized!!!',
  timestamp: new Date(),
};

const NO_TEAM_MEMBER_ERROR: ValidationError = {
  kind: 'validation',
  message:
    'A service must always have at least one assigned team member. Assign a team member before saving.',
  timestamp: new Date(),
};

@Injectable()
export class EditServiceUseCaseImpl implements EditServiceUseCase {
  constructor(
    @Inject(IServiceRepository)
    private readonly serviceRepository: ServiceRepository,
    private readonly securityContext: SecurityContext,
    @InjectQueue(SYNC_ASSIGNMENTS_QUEUE)
    private readonly serviceGroupAssignmentQueue: Queue<
      SyncServiceServiceGroupsEvent,
      void,
      typeof PIKSLOT_EVENTS.SERVICE_GROUP_ASSIGNMENT.SYNC_SERVICE_SERVICE_GROUPS
    >,
    @InjectQueue(SYNC_ASSIGNMENTS_QUEUE)
    private readonly serviceUserAssignmentQueue: Queue<
      SyncServiceToUsersEvent,
      void,
      typeof PIKSLOT_EVENTS.SERVICE_USER_ASSIGNMENT.SYNC_SERVICE_TO_USERS
    >,
    @Inject(IPikslotS3Service) private readonly s3Service: PikslotS3Service,
    @Inject(IUserRepository)
    private readonly userRepository: UserRepository,
    @Inject(IServiceGroupRepository)
    private readonly serviceGroupRepository: ServiceGroupRepository,
  ) {}

  async execute(
    command: EditServiceCommand,
  ): Promise<
    Result<
      void,
      | ServiceNotFoundError
      | ServiceAlreadyExistsError
      | UnauthorizedError
      | InfrastructureError
      | ValidationError
    >
  > {
    const callerRole = this.securityContext.role;

    if (!Service.canEditService(callerRole, true))
      return err(UNAUTHORIZED_ERROR); // a role that can never edit is refused before the lookup, so it learns nothing about which ids exist

    const found = await this.serviceRepository.findById(command.id);

    if (!found.ok) return err(found.error);

    if (!found.value) {
      return err({
        kind: 'service_not_found',
        message: `Service not found by id: ${command.id}`,
        timestamp: new Date(),
        by: 'id',
        value: command.id,
      } satisfies ServiceNotFoundError);
    }

    const businessId = found.value.businessId; // the stored business decides access, never the one in the request
    const isPartOfSameBusiness = this.securityContext.businessId === businessId;

    if (!Service.canEditService(callerRole, isPartOfSameBusiness))
      return err(UNAUTHORIZED_ERROR);

    if (command.associatedUsers.length === 0) return err(NO_TEAM_MEMBER_ERROR);

    const references = await checkServiceReferences(
      businessId,
      command.associatedUsers,
      command.associatedServiceGroups,
      this.userRepository,
      this.serviceGroupRepository,
    );

    if (!references.ok) return err(references.error);

    const serviceAvatar = acceptImageKey(
      command.serviceAvatar,
      found.value.serviceAvatar,
      {
        businessId: businessId,
        purpose: 'service_avatar',
        uploaderId: this.securityContext.userId,
      },
      (value) => this.s3Service.extractKeyFromUrl(value),
    );

    if (!serviceAvatar.ok) return err(serviceAvatar.error);

    const updated = found.value.update({
      title: command.title,
      description: command.description,
      serviceAvatar: serviceAvatar.value,
      durationInMins: command.durationInMins,
      bufferTimeInMins: command.bufferTimeInMins,
      cost: command.cost,
      isHiddenFromBookingPage: command.isHiddenFromBookingPage,
      colorCode: command.colorCode,
      updatedBy: command.updatedBy,
    });

    const saved = await this.serviceRepository.update(updated);

    if (!saved.ok) return err(saved.error);

    // sync service groups (full sync — adds new, removes dropped)
    await this.serviceGroupAssignmentQueue.add(
      PIKSLOT_EVENTS.SERVICE_GROUP_ASSIGNMENT.SYNC_SERVICE_SERVICE_GROUPS,
      {
        serviceId: command.id,
        serviceGroupIds: command.associatedServiceGroups,
        businessId,
        assignedBy: command.updatedBy,
        updatedAt: updated.updatedAt.toISOString(),
      },
    );

    // sync users (full sync — adds new, removes dropped)
    await this.serviceUserAssignmentQueue.add(
      PIKSLOT_EVENTS.SERVICE_USER_ASSIGNMENT.SYNC_SERVICE_TO_USERS,
      {
        serviceId: command.id,
        userIds: command.associatedUsers,
        businessId,
        assignedBy: command.updatedBy,
        updatedAt: updated.updatedAt.toISOString(),
      },
    );

    return ok(undefined);
  }
}

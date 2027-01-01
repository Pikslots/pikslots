import { Inject, Injectable } from '@nestjs/common';
import {
  err,
  InfrastructureError,
  IServiceGroupRepository,
  IServiceRepository,
  IUserRepository,
  ok,
  RegisterServiceCommand,
  RegisterServiceUseCase,
  Result,
  Service,
  ServiceAlreadyExistsError,
} from '@pikslots/domain';
import type {
  SyncServiceServiceGroupsEvent,
  SyncServiceToUsersEvent,
  ServiceGroupRepository,
  ServiceRepository,
  UnauthorizedError,
  UserRepository,
  ValidationError,
} from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';
import {
  IPikslotS3Service,
  type PikslotS3Service,
} from '../../../shared/s3/s3.service';
import { acceptImageKey } from '../../../shared/s3/image.key.guard';
import { v7 as uuidv7 } from 'uuid';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import {
  PIKSLOT_EVENTS,
  SYNC_ASSIGNMENTS_QUEUE,
} from '../../../shared/queue/jobs/pikslot.events';
import { checkServiceReferences } from '../service.references';

const UNAUTHORIZED_ERROR: UnauthorizedError = {
  kind: 'unauthorized',
  message: 'Can not register service : unauthorized!!!',
  timestamp: new Date(),
};

const NO_TEAM_MEMBER_ERROR: ValidationError = {
  kind: 'validation',
  message:
    'At least one team member must be assigned to the service before it can be created',
  timestamp: new Date(),
};

@Injectable()
export class RegisterServiceUseCaseImpl implements RegisterServiceUseCase {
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
    @Inject(IUserRepository)
    private readonly userRepository: UserRepository,
    @Inject(IServiceGroupRepository)
    private readonly serviceGroupRepository: ServiceGroupRepository,
    @Inject(IPikslotS3Service) private readonly s3Service: PikslotS3Service,
  ) {}

  async execute(
    command: RegisterServiceCommand,
  ): Promise<
    Result<
      Service,
      | ServiceAlreadyExistsError
      | UnauthorizedError
      | InfrastructureError
      | ValidationError
    >
  > {
    const callerRole = this.securityContext.role;
    const callerBusinessId = this.securityContext.businessId;
    const isPartOfSameBusiness = callerBusinessId === command.businessId;

    if (!Service.canRegisterService(callerRole, isPartOfSameBusiness))
      return err(UNAUTHORIZED_ERROR);

    if (command.associatedUsers.length === 0) return err(NO_TEAM_MEMBER_ERROR);

    const references = await checkServiceReferences(
      command.businessId,
      command.associatedUsers,
      command.associatedServiceGroups,
      this.userRepository,
      this.serviceGroupRepository,
    );

    if (!references.ok) return err(references.error);

    const serviceAvatar = acceptImageKey(
      command.serviceAvatar,
      null,
      {
        businessId: command.businessId,
        purpose: 'service_avatar',
        uploaderId: this.securityContext.userId,
      },
      (value) => this.s3Service.extractKeyFromUrl(value),
    );

    if (!serviceAvatar.ok) return err(serviceAvatar.error);

    const service = Service.create({
      id: uuidv7(),
      title: command.title,
      description: command.description,
      serviceAvatar: serviceAvatar.value,
      durationInMins: command.durationInMins,
      bufferTimeInMins: command.bufferTimeInMins,
      cost: command.cost,
      isHiddenFromBookingPage: command.isHiddenFromBookingPage,
      businessId: command.businessId,
      colorCode: command.colorCode,
      createdBy: command.createdBy,
    });

    const saved = await this.serviceRepository.save(service);

    if (!saved.ok) return err(saved.error);

    if (command.associatedServiceGroups.length > 0) {
      // (single) service --> sync  --> service groups (multiple)
      await this.serviceGroupAssignmentQueue.add(
        PIKSLOT_EVENTS.SERVICE_GROUP_ASSIGNMENT.SYNC_SERVICE_SERVICE_GROUPS,
        {
          serviceId: service.id,
          serviceGroupIds: command.associatedServiceGroups,
          businessId: command.businessId,
          assignedBy: command.createdBy,
          updatedAt: service.updatedAt.toISOString(),
        },
      );
    }

    if (command.associatedUsers.length > 0) {
      // (single) service  --> assing to --> users (multiple)
      await this.serviceUserAssignmentQueue.add(
        PIKSLOT_EVENTS.SERVICE_USER_ASSIGNMENT.SYNC_SERVICE_TO_USERS,
        {
          serviceId: service.id,
          userIds: command.associatedUsers,
          businessId: command.businessId,
          assignedBy: command.createdBy,
          updatedAt: service.updatedAt.toISOString(),
        },
      );
    }

    return ok(service);
  }
}

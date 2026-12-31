import { Inject, Injectable } from '@nestjs/common';
import {
  err,
  ok,
  InfrastructureError,
  IServiceUserAssignmentRepository,
  Result,
  ServiceUserAssignment,
  ServiceUserAssignmentAlreadyExistsError,
  AssignUserToServiceCommand,
  AssignUserToServiceUseCase,
  IServiceRepository,
  IUserRepository,
  UnauthorizedError,
} from '@pikslots/domain';
import type {
  ServiceRepository,
  ServiceUserAssignmentRepository,
  UserRepository,
} from '@pikslots/domain';
import { v7 as uuidv7 } from 'uuid';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { resolveTargetAccess } from '../../../shared/security/access/resolve.target.access';

const UNAUTHORIZED_ERROR: UnauthorizedError = {
  kind: 'unauthorized',
  message: 'Cannot assign service: unauthorized',
  timestamp: new Date(),
};

@Injectable()
export class AssignUserToServiceUseCaseImpl implements AssignUserToServiceUseCase {
  constructor(
    @Inject(IServiceUserAssignmentRepository)
    private readonly assignmentRepository: ServiceUserAssignmentRepository,
    @Inject(IUserRepository)
    private readonly userRepository: UserRepository,
    @Inject(IServiceRepository)
    private readonly serviceRepository: ServiceRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    command: AssignUserToServiceCommand,
  ): Promise<
    Result<
      ServiceUserAssignment,
      | ServiceUserAssignmentAlreadyExistsError
      | UnauthorizedError
      | InfrastructureError
    >
  > {
    const access = await resolveTargetAccess(
      this.userRepository,
      this.securityContext,
      command.userId,
    );
    if (!access.ok) return err(access.error);

    if (
      !access.value ||
      // the assignment must live in the target user's own business, whatever the request says
      access.value.targetBusinessId !== command.businessId ||
      !ServiceUserAssignment.canAssignService(
        this.securityContext.role,
        access.value.targetRole,
        access.value.isSelf,
        access.value.isPartOfSameBusiness,
      )
    ) {
      return err(UNAUTHORIZED_ERROR);
    }

    // the service itself must belong to that same business
    const service = await this.serviceRepository.findById(command.serviceId);
    if (!service.ok) return err(service.error as InfrastructureError);
    if (
      !service.value ||
      service.value.businessId !== access.value.targetBusinessId
    ) {
      return err(UNAUTHORIZED_ERROR);
    }

    const exists = await this.assignmentRepository.existsByServiceAndUser(
      command.serviceId,
      command.userId,
    );

    if (!exists.ok) return err(exists.error);

    if (exists.value) {
      return err<ServiceUserAssignmentAlreadyExistsError>({
        kind: 'service_user_assignment_already_exists',
        serviceId: command.serviceId,
        userId: command.userId,
        message: `User '${command.userId}' is already assigned to service '${command.serviceId}'`,
        timestamp: new Date(),
      });
    }

    const assignment = ServiceUserAssignment.create({
      id: uuidv7(),
      serviceId: command.serviceId,
      userId: command.userId,
      businessId: command.businessId,
      createdBy: command.createdBy,
    });

    const saved = await this.assignmentRepository.save(assignment);

    if (!saved.ok) return err(saved.error);

    return ok(assignment);
  }
}

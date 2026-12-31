import { Inject, Injectable } from '@nestjs/common';
import {
  err,
  ok,
  InfrastructureError,
  IServiceUserAssignmentRepository,
  Result,
  ServiceUserAssignment,
  ServiceUserAssignmentNotFoundError,
  RemoveUserFromServiceCommand,
  RemoveUserFromServiceUseCase,
  IUserRepository,
  UnauthorizedError,
} from '@pikslots/domain';
import type { ServiceUserAssignmentRepository } from '@pikslots/domain';
import type { UserRepository } from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { resolveTargetAccess } from '../../../shared/security/access/resolve.target.access';

const UNAUTHORIZED_ERROR: UnauthorizedError = {
  kind: 'unauthorized',
  message: 'Cannot remove service: unauthorized',
  timestamp: new Date(),
};

@Injectable()
export class RemoveUserFromServiceUseCaseImpl implements RemoveUserFromServiceUseCase {
  constructor(
    @Inject(IServiceUserAssignmentRepository)
    private readonly assignmentRepository: ServiceUserAssignmentRepository,
    @Inject(IUserRepository)
    private readonly userRepository: UserRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    command: RemoveUserFromServiceCommand,
  ): Promise<
    Result<
      void,
      | ServiceUserAssignmentNotFoundError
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
      !ServiceUserAssignment.canRemoveService(
        this.securityContext.role,
        access.value.targetRole,
        access.value.isSelf,
        access.value.isPartOfSameBusiness,
      )
    ) {
      return err(UNAUTHORIZED_ERROR);
    }

    const found = await this.assignmentRepository.findByServiceAndUser(
      command.serviceId,
      command.userId,
    );

    if (!found.ok) return err(found.error);

    if (!found.value) {
      return err<ServiceUserAssignmentNotFoundError>({
        kind: 'service_user_assignment_not_found',
        serviceId: command.serviceId,
        userId: command.userId,
        message: `User '${command.userId}' is not assigned to service '${command.serviceId}'`,
        timestamp: new Date(),
      });
    }

    const softDeleted = found.value.softDelete(command.deletedBy);

    const updated = await this.assignmentRepository.update(softDeleted);
    if (!updated.ok) return err(updated.error);

    return ok(undefined);
  }
}

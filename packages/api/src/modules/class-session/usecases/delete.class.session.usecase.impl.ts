import { Inject, Injectable } from '@nestjs/common';
import {
  ClassSession,
  err,
  IClassSessionRepository,
  ok,
} from '@pikslots/domain';
import type {
  ClassSessionNotFoundError,
  ClassSessionRepository,
  DeleteClassSessionCommand,
  DeleteClassSessionUseCase,
  InfrastructureError,
  Result,
  UnauthorizedError,
} from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { ClassSessionGuestNotifications } from '../events/class.session.guest.notifications.helper';

const UNAUTHORIZED_ERROR: UnauthorizedError = {
  kind: 'unauthorized',
  message: 'Cannot delete class session: unauthorized',
  timestamp: new Date(),
};

@Injectable()
export class DeleteClassSessionUseCaseImpl implements DeleteClassSessionUseCase {
  constructor(
    @Inject(IClassSessionRepository)
    private readonly classSessionRepository: ClassSessionRepository,
    private readonly securityContext: SecurityContext,
    private readonly guestNotifications: ClassSessionGuestNotifications,
  ) {}

  async execute(
    command: DeleteClassSessionCommand,
  ): Promise<
    Result<
      void,
      ClassSessionNotFoundError | UnauthorizedError | InfrastructureError
    >
  > {
    const found = await this.classSessionRepository.findById(command.id);
    if (!found.ok) return err(found.error);
    if (!found.value) {
      return err<ClassSessionNotFoundError>({
        kind: 'class_session_not_found',
        by: 'id',
        value: command.id,
        message: 'Class session not found',
        timestamp: new Date(),
      });
    }

    const isPartOfSameBusiness =
      this.securityContext.businessId === found.value.businessId;
    if (
      !ClassSession.canDeleteClassSession(
        this.securityContext.role,
        isPartOfSameBusiness,
      )
    )
      return err(UNAUTHORIZED_ERROR);

    const softDeleted = found.value.softDelete(command.deletedBy);
    const saved = await this.classSessionRepository.update(softDeleted);
    if (!saved.ok) return err(saved.error);

    if (!found.value.isCancelled)
      await this.guestNotifications.cancelled(softDeleted); // otherwise told when it was cancelled

    return ok(undefined);
  }
}

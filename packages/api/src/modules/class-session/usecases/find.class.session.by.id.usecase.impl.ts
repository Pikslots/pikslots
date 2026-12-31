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
  ClassSessionWithGuests,
  FindClassSessionByIdUseCase,
  InfrastructureError,
  Result,
  UnauthorizedError,
} from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';

const UNAUTHORIZED_ERROR: UnauthorizedError = {
  kind: 'unauthorized',
  message: 'Cannot view class session: unauthorized',
  timestamp: new Date(),
};

@Injectable()
export class FindClassSessionByIdUseCaseImpl implements FindClassSessionByIdUseCase {
  constructor(
    @Inject(IClassSessionRepository)
    private readonly classSessionRepository: ClassSessionRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    id: string,
  ): Promise<
    Result<
      ClassSessionWithGuests,
      ClassSessionNotFoundError | UnauthorizedError | InfrastructureError
    >
  > {
    const found = await this.classSessionRepository.findById(id);
    if (!found.ok) return err(found.error);
    const session = found.value;
    if (!session) {
      return err<ClassSessionNotFoundError>({
        kind: 'class_session_not_found',
        by: 'id',
        value: id,
        message: 'Class session not found',
        timestamp: new Date(),
      });
    }

    if (
      !ClassSession.canViewClassSessions(
        this.securityContext.role,
        this.securityContext.businessId === session.businessId,
        session.isRunBy(this.securityContext.userId),
      )
    )
      return err(UNAUTHORIZED_ERROR);

    const guests = await this.classSessionRepository.findGuestSummaries(
      session.id,
    );
    if (!guests.ok) return err(guests.error);

    return ok({ session, guests: guests.value });
  }
}

import { Inject, Injectable } from '@nestjs/common';
import {
  ClassSession,
  err,
  IClassSessionRepository,
  ok,
} from '@pikslots/domain';
import type {
  ClassSessionRepository,
  FindClassSessionsByCustomerUseCase,
  InfrastructureError,
  Result,
  UnauthorizedError,
} from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';

const UNAUTHORIZED_ERROR: UnauthorizedError = {
  kind: 'unauthorized',
  message: 'Cannot view class sessions: unauthorized',
  timestamp: new Date(),
};

@Injectable()
export class FindClassSessionsByCustomerUseCaseImpl implements FindClassSessionsByCustomerUseCase {
  constructor(
    @Inject(IClassSessionRepository)
    private readonly classSessionRepository: ClassSessionRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  /** Standard users only get the sessions they run. */
  async execute(
    businessId: string,
    customerId: string,
  ): Promise<Result<ClassSession[], UnauthorizedError | InfrastructureError>> {
    const { role, businessId: callerBusinessId, userId } = this.securityContext;
    const isPartOfSameBusiness = callerBusinessId === businessId;

    // isSelf=true here only lets a Standard user through; the result is
    // then narrowed to their own sessions below.
    if (!ClassSession.canViewClassSessions(role, isPartOfSameBusiness, true))
      return err(UNAUTHORIZED_ERROR);

    const result =
      await this.classSessionRepository.findAllByBusinessForCustomer(
        businessId,
        customerId,
      );
    if (!result.ok) return result;

    if (role === 'Standard') {
      return ok(result.value.filter((session) => session.isRunBy(userId)));
    }
    return ok(result.value);
  }
}

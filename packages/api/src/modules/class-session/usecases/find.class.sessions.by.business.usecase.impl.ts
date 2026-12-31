import { Inject, Injectable } from '@nestjs/common';
import { ClassSession, err, IClassSessionRepository } from '@pikslots/domain';
import type {
  ClassSessionRepository,
  FindClassSessionsByBusinessQuery,
  FindClassSessionsByBusinessUseCase,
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
export class FindClassSessionsByBusinessUseCaseImpl implements FindClassSessionsByBusinessUseCase {
  constructor(
    @Inject(IClassSessionRepository)
    private readonly classSessionRepository: ClassSessionRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  /**
   * Standard users only see sessions they run, so they must pass their own
   * userId. Elevated roles may omit userId to get the whole business.
   */
  async execute(
    query: FindClassSessionsByBusinessQuery,
  ): Promise<Result<ClassSession[], UnauthorizedError | InfrastructureError>> {
    const isSelf = query.userId === this.securityContext.userId;

    if (
      !ClassSession.canViewClassSessions(
        this.securityContext.role,
        this.securityContext.businessId === query.businessId,
        isSelf,
      )
    )
      return err(UNAUTHORIZED_ERROR);

    return this.classSessionRepository.findAllByBusiness(
      query.businessId,
      query.startDateTime,
      query.endDateTime,
      query.userId,
    );
  }
}

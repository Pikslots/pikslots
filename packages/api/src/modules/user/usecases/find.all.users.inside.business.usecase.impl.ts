import { Inject, Injectable } from '@nestjs/common';
import {
  err,
  InfrastructureError,
  IUserRepository,
  ok,
  Result,
  User,
  FindAllUsersInsideBusinessUseCase,
} from '@pikslots/domain';
import type { UnauthorizedError, UserRepository } from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';

const UNAUTHORIZED_ERROR: UnauthorizedError = {
  kind: 'unauthorized',
  message: 'can not get business users',
  timestamp: new Date(),
};
@Injectable()
export class FindAllUsersInsideBusinessUseCaseImpl implements FindAllUsersInsideBusinessUseCase {
  constructor(
    @Inject(IUserRepository) private readonly userRepository: UserRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    businessId: string,
  ): Promise<Result<User[], InfrastructureError | UnauthorizedError>> {
    const isPartOfSameBusiness = this.securityContext.businessId === businessId;

    if (
      !User.canViewBusinessUsers(
        this.securityContext.role,
        isPartOfSameBusiness,
      )
    )
      return err(UNAUTHORIZED_ERROR);

    const result = await this.userRepository.findAllByBusiness(businessId);
    if (!result.ok) return err(result.error);

    if (this.securityContext.role === 'Standard') {
      return ok(
        result.value.filter((user) => user.id === this.securityContext.userId),
      );
    }

    return ok(result.value);
  }
}

import { Inject, Injectable } from '@nestjs/common';
import {
  ClassGroup,
  err,
  IClassGroupRepository,
  InfrastructureError,
  ok,
  Result,
} from '@pikslots/domain';
import type { FindAllClassGroupsByBusinessUseCase } from '@pikslots/domain';
import type { ClassGroupRepository } from '@pikslots/domain';
import type { UnauthorizedError } from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';

const UNAUTHORIZED_ERROR: UnauthorizedError = {
  kind: 'unauthorized',
  message: 'Can not view class groups : unauthorized!!!',
  timestamp: new Date(),
};

@Injectable()
export class FindAllClassGroupsByBusinessUseCaseImpl implements FindAllClassGroupsByBusinessUseCase {
  constructor(
    @Inject(IClassGroupRepository)
    private readonly classGroupRepository: ClassGroupRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    businessId: string,
  ): Promise<Result<ClassGroup[], InfrastructureError | UnauthorizedError>> {
    const isPartOfSameBusiness = this.securityContext.businessId === businessId;

    if (
      !ClassGroup.canViewClassGroup(
        this.securityContext.role,
        isPartOfSameBusiness,
      )
    )
      return err(UNAUTHORIZED_ERROR);

    const result =
      await this.classGroupRepository.findAllByBusiness(businessId);

    if (!result.ok) return err(result.error);

    return ok(result.value);
  }
}

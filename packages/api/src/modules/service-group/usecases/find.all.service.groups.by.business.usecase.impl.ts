import { Inject, Injectable } from '@nestjs/common';
import {
  err,
  InfrastructureError,
  IServiceGroupRepository,
  ok,
  Result,
  ServiceGroup,
} from '@pikslots/domain';
import type {
  FindAllServiceGroupsByBusinessUseCase,
  ServiceGroupRepository,
} from '@pikslots/domain';
import type { UnauthorizedError } from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';

const UNAUTHORIZED_ERROR: UnauthorizedError = {
  kind: 'unauthorized',
  message: 'Can not view service groups : unauthorized!!!',
  timestamp: new Date(),
};

@Injectable()
export class FindAllServiceGroupsByBusinessUseCaseImpl implements FindAllServiceGroupsByBusinessUseCase {
  constructor(
    @Inject(IServiceGroupRepository)
    private readonly serviceGroupRepository: ServiceGroupRepository,
    private readonly securityContext: SecurityContext,
  ) {}
  async execute(
    businessId: string,
  ): Promise<Result<ServiceGroup[], InfrastructureError | UnauthorizedError>> {
    const isPartOfSameBusiness = this.securityContext.businessId === businessId;

    if (
      !ServiceGroup.canViewServiceGroup(
        this.securityContext.role,
        isPartOfSameBusiness,
      )
    )
      return err(UNAUTHORIZED_ERROR);

    const allServiceGroupsByBusiness =
      await this.serviceGroupRepository.findAllByBusiness(businessId);

    if (!allServiceGroupsByBusiness.ok)
      return err(allServiceGroupsByBusiness.error);

    return ok(allServiceGroupsByBusiness.value);
  }
}

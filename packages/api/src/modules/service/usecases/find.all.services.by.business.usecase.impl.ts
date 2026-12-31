import { Inject, Injectable } from '@nestjs/common';
import {
  err,
  InfrastructureError,
  IServiceRepository,
  ok,
  Result,
  FindAllServicesByBusinessUseCase,
  Service,
} from '@pikslots/domain';
import type { ServiceRepository, UnauthorizedError } from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';

const UNAUTHORIZED_ERROR: UnauthorizedError = {
  kind: 'unauthorized',
  message: 'Can not view services : unauthorized!!!',
  timestamp: new Date(),
};

@Injectable()
export class FindAllServicesByBusinessUseCaseImpl implements FindAllServicesByBusinessUseCase {
  constructor(
    @Inject(IServiceRepository)
    private readonly serviceRepository: ServiceRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    businessId: string,
  ): Promise<Result<Service[], InfrastructureError | UnauthorizedError>> {
    const isPartOfSameBusiness = this.securityContext.businessId === businessId;

    if (
      !Service.canViewService(this.securityContext.role, isPartOfSameBusiness)
    )
      return err(UNAUTHORIZED_ERROR);

    const services = await this.serviceRepository.findAllByBusiness(businessId);

    if (!services.ok) return err(services.error);

    return ok(services.value);
  }
}

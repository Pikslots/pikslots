import { Inject, Injectable } from '@nestjs/common';
import {
  Customer,
  type CustomerRepository,
  err,
  ok,
  ExportCustomersByBusinessUseCase,
  ICustomerRepository,
  InfrastructureError,
  Result,
  UnauthorizedError,
} from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';

const UNAUTHORIZED_ERROR: UnauthorizedError = {
  kind: 'unauthorized',
  message: 'Access Denied',
  timestamp: new Date(),
};

@Injectable()
export class ExportCustomersByBusinessUseCaseImpl implements ExportCustomersByBusinessUseCase {
  constructor(
    @Inject(ICustomerRepository)
    private readonly customerRepository: CustomerRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  execute(
    businessId: string,
  ): Promise<
    Result<AsyncIterable<Customer>, UnauthorizedError | InfrastructureError>
  > {
    const callerRole = this.securityContext.role;
    const callerBusinessId = this.securityContext.businessId;
    const isPartOfSameBusiness = callerBusinessId === businessId;

    if (!Customer.canImportExportCustomers(callerRole, isPartOfSameBusiness))
      return Promise.resolve(err(UNAUTHORIZED_ERROR));

    return Promise.resolve(
      ok(this.customerRepository.streamAllByBusiness(businessId)),
    );
  }
}

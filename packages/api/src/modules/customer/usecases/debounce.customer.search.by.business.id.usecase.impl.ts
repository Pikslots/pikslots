import { Inject, Injectable } from '@nestjs/common';
import {
  Customer,
  DebounceCustomerSearchByBusinessIdUseCase,
  err,
  FullName,
  ICustomerRepository,
  InfrastructureError,
  ok,
  Result,
} from '@pikslots/domain';
import type { CustomerRepository, UnauthorizedError } from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';

const UNAUTHORIZED_ERROR: UnauthorizedError = {
  kind: 'unauthorized',
  message: 'Access Denied',
  timestamp: new Date(),
};

@Injectable()
export class DebounceCustomerSearchByBusinessIdUseCaseImpl implements DebounceCustomerSearchByBusinessIdUseCase {
  constructor(
    @Inject(ICustomerRepository)
    private readonly customerRepository: CustomerRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    businessId: string,
    searchString: string,
  ): Promise<
    Result<
      {
        id: string;
        fullName: FullName;
        profileImageUrl: string | null;
        email: string | null;
      }[],
      InfrastructureError | UnauthorizedError
    >
  > {
    const isPartOfSameBusiness = this.securityContext.businessId === businessId;

    if (
      !Customer.canViewCustomer(this.securityContext.role, isPartOfSameBusiness)
    )
      return err(UNAUTHORIZED_ERROR);

    const customersFound =
      await this.customerRepository.debounceCustomerSearchByBusiness(
        businessId,
        searchString,
      );

    if (!customersFound.ok) return err(customersFound.error);

    if (!customersFound.value) return ok([]);

    return ok(customersFound.value);
  }
}

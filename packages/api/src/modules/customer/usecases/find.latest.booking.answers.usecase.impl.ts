import { Inject, Injectable } from '@nestjs/common';
import {
  err,
  Customer,
  ICustomerRepository,
  type CustomerNotFoundError,
  type CustomerRepository,
  type FindLatestBookingAnswersCommand,
  type FindLatestBookingAnswersUseCase,
  type InfrastructureError,
  type LatestBookingAnswers,
  type Result,
  type UnauthorizedError,
} from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';

/**
 * The custom field answers of a customer's most recently made booking that has
 * any, for the "Answers from latest booking" block on their About tab.
 */
@Injectable()
export class FindLatestBookingAnswersUseCaseImpl implements FindLatestBookingAnswersUseCase {
  constructor(
    @Inject(ICustomerRepository)
    private readonly customerRepository: CustomerRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    command: FindLatestBookingAnswersCommand,
  ): Promise<
    Result<
      LatestBookingAnswers | null,
      UnauthorizedError | CustomerNotFoundError | InfrastructureError
    >
  > {
    const found = await this.customerRepository.findById(command.customerId);
    if (!found.ok) return err(found.error);

    if (!found.value) {
      return err<CustomerNotFoundError>({
        kind: 'customer_not_found',
        message: `Customer not found by id: ${command.customerId}`,
        timestamp: new Date(),
        by: 'id',
        value: command.customerId,
      });
    }

    const isPartOfSameBusiness =
      this.securityContext.businessId === found.value.businessId;
    if (
      !Customer.canViewCustomer(this.securityContext.role, isPartOfSameBusiness)
    ) {
      return err<UnauthorizedError>({
        kind: 'unauthorized',
        message: 'Access Denied',
        timestamp: new Date(),
      });
    }

    return this.customerRepository.findLatestBookingAnswers(command.customerId);
  }
}

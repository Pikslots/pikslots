import { Inject, Injectable } from '@nestjs/common';
import {
  err,
  ok,
  Customer,
  CustomerNotFoundError,
  DeleteCustomerCommand,
  DeleteCustomerUseCase,
  type BookingRepository,
  type CustomerRepository,
  HasUpcomingBookingsError,
  IBookingRepository,
  ICustomerRepository,
  InfrastructureError,
  Result,
  UnauthorizedError,
} from '@pikslots/domain';
import { hasUpcomingBookings } from '../../booking/errors/has.upcoming.bookings.error';
import { SecurityContext } from '../../../shared/security/context/security.context';

const UNAUTHORIZED_ERROR: UnauthorizedError = {
  kind: 'unauthorized',
  message: 'Can not delete customer : unauthorized!!!',
  timestamp: new Date(),
};

@Injectable()
export class DeleteCustomerUseCaseImpl implements DeleteCustomerUseCase {
  constructor(
    @Inject(ICustomerRepository)
    private readonly customerRepository: CustomerRepository,
    @Inject(IBookingRepository)
    private readonly bookingRepository: BookingRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    command: DeleteCustomerCommand,
  ): Promise<
    Result<
      void,
      | CustomerNotFoundError
      | HasUpcomingBookingsError
      | UnauthorizedError
      | InfrastructureError
    >
  > {
    const found = await this.customerRepository.findById(command.id);

    if (!found.ok) return err(found.error);

    if (!found.value) {
      return err({
        kind: 'customer_not_found',
        message: `Customer not found by id: ${command.id}`,
        timestamp: new Date(),
        by: 'id',
        value: command.id,
      } satisfies CustomerNotFoundError);
    }

    const callerRole = this.securityContext.role;
    const callerBusinessId = this.securityContext.businessId;
    const isPartOfSameBusiness = callerBusinessId === found.value.businessId;

    if (!Customer.canDeleteCustomer(callerRole, isPartOfSameBusiness))
      return err(UNAUTHORIZED_ERROR);

    const upcoming = await this.bookingRepository.countUpcoming({
      businessId: found.value.businessId,
      by: 'customer',
      id: found.value.id,
      now: new Date(),
    });
    if (!upcoming.ok) return err(upcoming.error);

    if (upcoming.value.bookings > 0 || upcoming.value.classSessions > 0)
      return err(hasUpcomingBookings('This customer', upcoming.value));

    const softDeleted = found.value.softDelete(command.deletedBy);

    const saved = await this.customerRepository.update(softDeleted);

    if (!saved.ok)
      return err(saved.error as CustomerNotFoundError | InfrastructureError); // a soft delete changes no email or phone, so it can't collide

    return ok(undefined);
  }
}

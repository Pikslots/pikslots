import type { InfrastructureError, Result, UnauthorizedError } from '../../shared';
import type { BookingProps } from '../booking.entity';

export const IFindBookingsByCustomerUseCase = Symbol('IFindBookingsByCustomerUseCase');

export interface FindBookingsByCustomerUseCase {
  execute(
    businessId: string,
    customerId: string,
  ): Promise<
    Result<
      Pick<
        BookingProps,
        | 'id'
        | 'bookingId'
        | 'bookingStartTime'
        | 'bookingEndTime'
        | 'userId'
        | 'serviceSnapshot'
        | 'serviceId'
        | 'customerId'
        | 'status'
        | 'notes'
        | 'customFieldAnswers'
        | 'paymentStatus'
        | 'cancelledAt'
        | 'cancelledBy'
        | 'cancelledByUserId'
      >[],
      UnauthorizedError | InfrastructureError
    >
  >;
}

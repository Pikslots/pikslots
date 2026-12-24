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
        | 'bookingDate'
        | 'bookingStartTime'
        | 'bookingEndTime'
        | 'userId'
        | 'serviceSnapshot'
        | 'serviceId'
        | 'customerId'
        | 'label'
        | 'notes'
        | 'customFieldAnswers'
        | 'paymentStatus'
      >[],
      UnauthorizedError | InfrastructureError
    >
  >;
}

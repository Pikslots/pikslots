import type { Result } from '../../shared';
import type { BookingPolicies } from '../../business/value-objects/booking.vo';
import type { CustomerManageBookingError } from '../errors';
import type { BookingStatus } from '../../booking/booking.entity';
import type { CustomerManageBookingActionState } from '../customer.manage.booking.policy';

export interface CustomerFindBookingCommand {
  token: string;
}

export interface CustomerManageBookingDetails {
  businessSlug: string;
  businessName: string;
  bookingRef: string;
  serviceId: string;
  serviceTitle: string;
  durationInMins: number;
  userId: string | null;
  teamMemberName: string;
  bookingStartTime: string;
  bookingEndTime: string;
  status: BookingStatus;
  timeZone: string;
  customerName: string;
  maskedEmail: string;
  reschedule: CustomerManageBookingActionState;
  cancel: CustomerManageBookingActionState;
  cancellationPolicy: BookingPolicies['cancellationPolicy'];
}

export const ICustomerFindBookingUseCase = Symbol('ICustomerFindBookingUseCase');

export interface CustomerFindBookingUseCase {
  execute(
    command: CustomerFindBookingCommand,
  ): Promise<Result<CustomerManageBookingDetails, CustomerManageBookingError>>;
}

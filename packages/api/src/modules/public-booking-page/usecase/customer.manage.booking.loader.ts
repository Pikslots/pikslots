import { Inject, Injectable } from '@nestjs/common';
import {
  err,
  IBookingRepository,
  IBusinessRepository,
  ICustomerRepository,
  customerManageBookingActionState,
  ok,
} from '@pikslots/domain';
import type {
  Booking,
  BookingRepository,
  Business,
  BusinessRepository,
  Customer,
  CustomerRepository,
  InfrastructureError,
  CustomerManageBookingAction,
  CustomerManageBookingActionState,
  CustomerManageBookingLinkInvalidError,
  CustomerManageBookingNotAllowedError,
  Result,
} from '@pikslots/domain';
import {
  CUSTOMER_MANAGE_BOOKING_LINK_INVALID,
  CustomerManageBookingTokenService,
} from '../../../shared/customer-manage-booking/customer.manage.booking.token.service';

export interface LoadedCustomerManageBooking {
  booking: Booking;
  business: Business;
  /** Null when the customer was deleted. */
  customer: Customer | null;
  /** The address codes go to; empty when there is none. */
  customerEmail: string;
}

/**
 * Turns the token in a "Manage booking" link into its booking, business and
 * customer. A cancelled booking is still found, so the page can say it is
 * cancelled. The link stops working when the booking is deleted, or when its
 * time changed after the email was sent: only the newest email's link works.
 */
@Injectable()
export class CustomerManageBookingLoader {
  constructor(
    private readonly tokens: CustomerManageBookingTokenService,
    @Inject(IBookingRepository)
    private readonly bookingRepository: BookingRepository,
    @Inject(IBusinessRepository)
    private readonly businessRepository: BusinessRepository,
    @Inject(ICustomerRepository)
    private readonly customerRepository: CustomerRepository,
  ) {}

  async load(
    token: string,
  ): Promise<
    Result<
      LoadedCustomerManageBooking,
      CustomerManageBookingLinkInvalidError | InfrastructureError
    >
  > {
    const verified = this.tokens.verify(token);
    if (!verified.ok) return err(verified.error);
    const { bookingId, businessId, bookingStartTime } = verified.value;

    const bookingResult = await this.bookingRepository.findById(bookingId);
    if (!bookingResult.ok) return err(bookingResult.error);
    const booking = bookingResult.value;
    // The token is ours, so a missing booking was deleted since it was sent.
    if (!booking) return err(CUSTOMER_MANAGE_BOOKING_LINK_INVALID('expired'));
    if (booking.businessId !== businessId)
      return err(CUSTOMER_MANAGE_BOOKING_LINK_INVALID('invalid'));
    if (Date.parse(booking.bookingStartTime) !== Date.parse(bookingStartTime))
      return err(CUSTOMER_MANAGE_BOOKING_LINK_INVALID('expired'));

    const businessResult = await this.businessRepository.findById(businessId);
    if (!businessResult.ok)
      return err(businessResult.error as InfrastructureError);
    const business = businessResult.value;
    if (!business) return err(CUSTOMER_MANAGE_BOOKING_LINK_INVALID('invalid'));

    const customerResult = await this.customerRepository.findById(
      booking.customerId,
    );
    if (!customerResult.ok && customerResult.error.kind === 'infrastructure')
      return err(customerResult.error);
    const found = customerResult.ok ? customerResult.value : null;
    const customer = found && !found.isDeleted ? found : null;

    return ok({
      booking,
      business,
      customer,
      customerEmail: customer?.email?.trim() ?? '',
    });
  }

  /** Whether the customer may do `action` now, counting a missing email as a block. */
  actionState(
    loaded: LoadedCustomerManageBooking,
    action: CustomerManageBookingAction,
    now: Date = new Date(),
  ): CustomerManageBookingActionState {
    const state = customerManageBookingActionState(
      action,
      loaded.booking,
      loaded.business.bookingSetup,
      loaded.business.bookingPolicies,
      now,
    );
    if (!state.allowed) return state;
    if (!loaded.customerEmail)
      return { allowed: false, blockedReason: 'no_email' };
    return state;
  }

  /** The error for an action `actionState` refused. */
  notAllowed(
    action: CustomerManageBookingAction,
    state: CustomerManageBookingActionState,
  ): CustomerManageBookingNotAllowedError {
    const reason = state.blockedReason ?? 'disabled';
    const verb = action === 'reschedule' ? 'rescheduled' : 'cancelled';
    const message = {
      cancelled: `This booking is already cancelled`,
      disabled: `This booking can't be ${verb} online`,
      started: `This booking has already started and can't be ${verb}`,
      too_late: `It's too late to have this booking ${verb} online`,
      no_email: `There is no email on this booking to verify the request with`,
    }[reason];
    return {
      kind: 'customer_manage_booking_not_allowed',
      action,
      reason,
      message,
      timestamp: new Date(),
    };
  }
}

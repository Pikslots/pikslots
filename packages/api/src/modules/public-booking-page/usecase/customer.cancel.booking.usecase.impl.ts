import { Inject, Injectable } from '@nestjs/common';
import { err, IBookingRepository, ok } from '@pikslots/domain';
import type {
  Booking,
  BookingRepository,
  CustomerCancelBookingCommand,
  CustomerCancelBookingUseCase,
  CustomerManageBookingCodeInvalidError,
  CustomerManageBookingError,
  Result,
} from '@pikslots/domain';
import { CUSTOMER_MANAGE_BOOKING_CODE_INVALID_MESSAGE } from '@pikslots/shared';
import { CustomerManageBookingCodeService } from '../../../shared/cache/customer-manage-booking/customer.manage.booking.code.service';
import { CUSTOMER_MANAGE_BOOKING_LINK_INVALID } from '../../../shared/customer-manage-booking/customer.manage.booking.token.service';
import { CustomerManageBookingLoader } from './customer.manage.booking.loader';
import { CustomerManageBookingNotifications } from './customer.manage.booking.notifications';

/**
 * The customer cancels their own booking from the "Manage booking" link, after
 * typing the code emailed to them. Its status becomes cancelled, as when the
 * team cancels it from the dashboard: the booking is kept, its time is free
 * again, and the team and the customer are both emailed.
 */
@Injectable()
export class CustomerCancelBookingUseCaseImpl implements CustomerCancelBookingUseCase {
  constructor(
    private readonly loader: CustomerManageBookingLoader,
    private readonly codes: CustomerManageBookingCodeService,
    @Inject(IBookingRepository)
    private readonly bookingRepository: BookingRepository,
    private readonly notifications: CustomerManageBookingNotifications,
  ) {}

  async execute(
    command: CustomerCancelBookingCommand,
  ): Promise<Result<Booking, CustomerManageBookingError>> {
    const loaded = await this.loader.load(command.token);
    if (!loaded.ok) return err(loaded.error);
    const { booking } = loaded.value;

    const state = this.loader.actionState(loaded.value, 'cancel');
    if (!state.allowed) return err(this.loader.notAllowed('cancel', state));

    if (!(await this.codes.consume(booking.id, 'cancel', command.code)))
      return err<CustomerManageBookingCodeInvalidError>({
        kind: 'customer_manage_booking_code_invalid',
        message: CUSTOMER_MANAGE_BOOKING_CODE_INVALID_MESSAGE,
        timestamp: new Date(),
      });

    // the customer is the actor, as on bookings they make on the public page
    const cancelled = booking.cancel(booking.customerId);
    const saved = await this.bookingRepository.update(cancelled);
    if (!saved.ok)
      return err(
        saved.error.kind === 'booking_not_found'
          ? CUSTOMER_MANAGE_BOOKING_LINK_INVALID('expired') // deleted meanwhile
          : saved.error,
      );

    await this.notifications.cancelled(cancelled);
    return ok(cancelled);
  }
}

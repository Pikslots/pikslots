import { Inject, Injectable } from '@nestjs/common';
import { bookingWindowRange } from '@pikslots/datetime';
import { err, IBookingRepository, ok } from '@pikslots/domain';
import type {
  BookingConflictError,
  BookingRepository,
  CustomerManageBookingCodeInvalidError,
  CustomerManageBookingError,
  CustomerManageBookingTimeUnavailableError,
  CustomerRescheduleBookingCommand,
  CustomerRescheduleBookingResult,
  CustomerRescheduleBookingUseCase,
  Result,
} from '@pikslots/domain';
import { CUSTOMER_MANAGE_BOOKING_CODE_INVALID_MESSAGE } from '@pikslots/shared';
import { CustomerManageBookingCodeService } from '../../../shared/cache/customer-manage-booking/customer.manage.booking.code.service';
import {
  CUSTOMER_MANAGE_BOOKING_LINK_INVALID,
  CustomerManageBookingTokenService,
} from '../../../shared/customer-manage-booking/customer.manage.booking.token.service';
import { CustomerManageBookingLoader } from './customer.manage.booking.loader';
import { CustomerManageBookingNotifications } from './customer.manage.booking.notifications';
import { TeamMemberAvailabilityService } from '../../user/services/team.member.availability.service';

/**
 * The customer moves their own booking to another time from the "Manage
 * booking" link, after typing the code emailed to them. The service, team
 * member and booking reference stay the same. The new time must be one the
 * booking page would offer: within the lead time and scheduling window, and
 * free. The time and the conflict are checked before the code is used up, so a
 * slot taken meanwhile doesn't cost the customer their code.
 */
@Injectable()
export class CustomerRescheduleBookingUseCaseImpl implements CustomerRescheduleBookingUseCase {
  constructor(
    private readonly loader: CustomerManageBookingLoader,
    private readonly codes: CustomerManageBookingCodeService,
    private readonly tokens: CustomerManageBookingTokenService,
    @Inject(IBookingRepository)
    private readonly bookingRepository: BookingRepository,
    private readonly notifications: CustomerManageBookingNotifications,
    private readonly teamMemberAvailability: TeamMemberAvailabilityService,
  ) {}

  async execute(
    command: CustomerRescheduleBookingCommand,
  ): Promise<
    Result<CustomerRescheduleBookingResult, CustomerManageBookingError>
  > {
    const loaded = await this.loader.load(command.token);
    if (!loaded.ok) return err(loaded.error);
    const { booking, business } = loaded.value;

    const state = this.loader.actionState(loaded.value, 'reschedule');
    if (!state.allowed) return err(this.loader.notAllowed('reschedule', state));
    if (!booking.userId)
      return err(
        this.loader.notAllowed('reschedule', {
          allowed: false,
          blockedReason: 'disabled',
        }),
      );

    const start = Date.parse(command.bookingStartTime);
    const timeZone = business.locationDetails.timeZone;
    const window = bookingWindowRange(
      timeZone,
      business.bookingPolicies.leadTime,
      business.bookingPolicies.scheduleWindow,
    );
    if (
      Number.isNaN(start) ||
      start < Date.parse(window.start) ||
      start >= Date.parse(window.end) ||
      start === Date.parse(booking.bookingStartTime)
    )
      return err<CustomerManageBookingTimeUnavailableError>({
        kind: 'customer_manage_booking_time_unavailable',
        bookingStartTime: command.bookingStartTime,
        message: 'This time is not available. Please pick another one.',
        timestamp: new Date(),
      });

    const bookingStartTime = new Date(start).toISOString();
    const bookingEndTime = new Date(
      start + booking.serviceSnapshot.durationInMins * 60_000,
    ).toISOString();

    // The page only offers times inside the team member's working hours and
    // outside their breaks and time off
    const unavailable =
      await this.teamMemberAvailability.findUnavailableReasons({
        userId: booking.userId,
        businessId: booking.businessId,
        startTime: bookingStartTime,
        endTime: bookingEndTime,
        timeZone,
      });
    if (!unavailable.ok) return err(unavailable.error);
    if (unavailable.value.length > 0)
      return err<CustomerManageBookingTimeUnavailableError>({
        kind: 'customer_manage_booking_time_unavailable',
        bookingStartTime: command.bookingStartTime,
        message: 'This time is not available. Please pick another one.',
        timestamp: new Date(),
      });

    const conflict = await this.bookingRepository.hasConflict(
      booking.businessId,
      booking.userId,
      bookingStartTime,
      bookingEndTime,
      booking.id,
    );
    if (!conflict.ok) return err(conflict.error);
    if (conflict.value)
      return err<BookingConflictError>({
        kind: 'booking_conflict',
        message: 'This time was just booked. Please pick another one.',
        startTime: bookingStartTime,
        endTime: bookingEndTime,
        timestamp: new Date(),
      });

    if (!(await this.codes.consume(booking.id, 'reschedule', command.code)))
      return err<CustomerManageBookingCodeInvalidError>({
        kind: 'customer_manage_booking_code_invalid',
        message: CUSTOMER_MANAGE_BOOKING_CODE_INVALID_MESSAGE,
        timestamp: new Date(),
      });

    const rescheduled = booking.update({
      bookingStartTime,
      bookingEndTime,
      serviceId: booking.serviceId,
      customerId: booking.customerId,
      userId: booking.userId,
      // the customer is the actor, as on bookings they make on the public page
      updatedBy: booking.customerId,
    });
    // Checked again as it is saved: someone else may have taken the time since
    const saved = await this.bookingRepository.updateIfFree(rescheduled);
    if (!saved.ok) {
      if (saved.error.kind === 'booking_not_found')
        return err(CUSTOMER_MANAGE_BOOKING_LINK_INVALID('expired')); // cancelled meanwhile
      if (saved.error.kind === 'booking_conflict')
        return err<BookingConflictError>({
          ...saved.error,
          message: 'This time was just booked. Please pick another one.',
        });
      return err(saved.error);
    }

    await this.notifications.rescheduled(rescheduled, booking);

    return ok({
      booking: rescheduled,
      token: this.tokens.sign({
        bookingId: rescheduled.id,
        businessId: rescheduled.businessId,
        bookingStartTime: rescheduled.bookingStartTime,
        bookingEndTime: rescheduled.bookingEndTime,
      }),
    });
  }
}

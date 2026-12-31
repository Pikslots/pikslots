import { Inject, Injectable } from '@nestjs/common';
import { bookingWindowRange } from '@pikslots/datetime';
import {
  err,
  IBookingRepository,
  IServiceRepository,
  lastChangeTime,
  ok,
} from '@pikslots/domain';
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
  ServiceRepository,
} from '@pikslots/domain';
import { CUSTOMER_MANAGE_BOOKING_CODE_INVALID_MESSAGE } from '@pikslots/shared';
import { CustomerManageBookingCodeService } from '../../../shared/cache/customer-manage-booking/customer.manage.booking.code.service';
import {
  CUSTOMER_MANAGE_BOOKING_LINK_INVALID,
  CustomerManageBookingTokenService,
} from '../../../shared/customer-manage-booking/customer.manage.booking.token.service';
import { CustomerManageBookingLoader } from './customer.manage.booking.loader';
import { CustomerManageBookingNotifications } from './customer.manage.booking.notifications';
import { TeamMemberSlotsService } from '../../user/services/team.member.slots.service';

/**
 * The customer moves their own booking to another time from the "Manage
 * booking" link, after typing the code emailed to them. The service, team
 * member and booking reference stay the same. The new time must be one the
 * booking page would offer: within the lead time and scheduling window, a free
 * slot of the team member, and far enough ahead that the cancellation policy
 * would still let it be changed. The time and the conflict are checked before
 * the code is used up, so a slot taken meanwhile doesn't cost the customer
 * their code.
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
    @Inject(IServiceRepository)
    private readonly serviceRepository: ServiceRepository,
    private readonly slots: TeamMemberSlotsService,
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

    const timeUnavailable = err<CustomerManageBookingTimeUnavailableError>({
      kind: 'customer_manage_booking_time_unavailable',
      bookingStartTime: command.bookingStartTime,
      message: 'This time is not available. Please pick another one.',
      timestamp: new Date(),
    });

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
      return timeUnavailable;

    const bookingStartTime = new Date(start).toISOString();
    const bookingEndTime = new Date(
      start + booking.serviceSnapshot.durationInMins * 60_000,
    ).toISOString();

    // A time so close that the policy would no longer let it be changed is not
    // one to move to: the customer could book at short notice this way.
    const cutoff = lastChangeTime(
      bookingStartTime,
      business.bookingPolicies.cancellationPolicy,
    );
    if (cutoff.getTime() <= Date.now()) return timeUnavailable;

    // The buffer is the service's, as on the page; none if the service is gone
    const service = await this.serviceRepository.findById(booking.serviceId);
    if (!service.ok && service.error.kind === 'infrastructure')
      return err(service.error);
    const bufferTimeInMins = service.ok
      ? (service.value?.bufferTimeInMins ?? 0)
      : 0;

    // Only a slot the page would offer: on the slot grid, inside the working
    // hours, clear of breaks, time off, other bookings and their buffer. The
    // booking's own time doesn't block it.
    const isFreeSlot = await this.slots.isFreeSlot({
      userId: booking.userId,
      businessId: booking.businessId,
      startTime: bookingStartTime,
      timeZone,
      durationInMins: booking.serviceSnapshot.durationInMins,
      bufferTimeInMins,
      ignore: {
        startTime: booking.bookingStartTime,
        endTime: booking.bookingEndTime,
      },
    });
    if (!isFreeSlot.ok) return err(isFreeSlot.error);
    if (!isFreeSlot.value) return timeUnavailable;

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

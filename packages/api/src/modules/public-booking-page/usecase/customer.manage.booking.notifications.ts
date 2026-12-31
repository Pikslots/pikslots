import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type {
  Booking,
  BookingCustomerEvent,
  BookingTeamEvent,
} from '@pikslots/domain';
import { Queue } from 'bullmq';
import {
  toBookingCustomerNotificationSnapshot,
  toBookingTeamNotificationSnapshot,
  type BookingCustomerNotificationJobData,
  type BookingTeamNotificationJobData,
} from '../../../shared/queue/jobs';
import {
  BOOKING_CUSTOMER_NOTIFICATION_QUEUE,
  BOOKING_TEAM_NOTIFICATION_QUEUE,
} from '../../../shared/queue/jobs/pikslot.events';

/**
 * Tells the team and the customer about a change the customer made from their
 * "Manage booking" link. No team member did it, so `actorUserId` is null.
 */
@Injectable()
export class CustomerManageBookingNotifications {
  constructor(
    @InjectQueue(BOOKING_TEAM_NOTIFICATION_QUEUE)
    private readonly teamQueue: Queue<
      BookingTeamNotificationJobData,
      void,
      BookingTeamEvent
    >,
    @InjectQueue(BOOKING_CUSTOMER_NOTIFICATION_QUEUE)
    private readonly customerQueue: Queue<
      BookingCustomerNotificationJobData,
      void,
      BookingCustomerEvent
    >,
  ) {}

  async cancelled(booking: Booking): Promise<void> {
    await this.teamQueue.add('booking_cancelled', {
      event: 'booking_cancelled',
      businessId: booking.businessId,
      actorUserId: null,
      booking: toBookingTeamNotificationSnapshot(booking),
    });
    await this.customerQueue.add('booking_cancelled', {
      event: 'booking_cancelled',
      businessId: booking.businessId,
      actor: 'customer',
      booking: toBookingCustomerNotificationSnapshot(booking),
    });
  }

  async rescheduled(booking: Booking, previous: Booking): Promise<void> {
    await this.teamQueue.add('booking_updated', {
      event: 'booking_updated',
      businessId: booking.businessId,
      actorUserId: null,
      booking: toBookingTeamNotificationSnapshot(booking),
      previous: toBookingTeamNotificationSnapshot(previous),
    });
    await this.customerQueue.add('booking_updated', {
      event: 'booking_updated',
      businessId: booking.businessId,
      actor: 'customer',
      booking: toBookingCustomerNotificationSnapshot(booking),
      previous: toBookingCustomerNotificationSnapshot(previous),
    });
  }
}

import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { IBookingRepository } from '@pikslots/domain';
import type {
  BookingReminderKind,
  BookingRepository,
  ClaimedBookingReminder,
} from '@pikslots/domain';
import { Queue } from 'bullmq';
import { NotificationDispatchService } from '../../../shared/realtime/notification.dispatch.service';
import { NOTIFICATION_ICON_CLASS_NAMES } from '../../../shared/realtime/notification.dispatch.types';
import {
  BOOKING_REMINDER_JOBS,
  type BookingReminderJobData,
  type BookingReminderJobName,
} from '../../../shared/queue/jobs';
import { BOOKING_REMINDER_QUEUE } from '../../../shared/queue/jobs/pikslot.events';

/**
 * How long after its reminder time a booking is still reminded. Covers a
 * missed tick or a short restart. It also decides what happens to a booking
 * made or moved after its reminder time: within the grace it is reminded
 * right away, later than that it gets no reminder.
 */
export const REMINDER_GRACE_MINUTES = 10;

const BOOKINGS_HREF = '/home/bookings';

/**
 * Every minute, sends the booking reminders that are due. A booking gets up to
 * three, each at its own time:
 * - the customer's, at the time in Settings → Notifications → Customer notifications
 * - the assigned team member's, at the time in Settings → Notifications → Team notifications
 * - the assigned team member's own, in the app, at the time in their "Your notifications"
 *
 * Every API instance runs this task. Claiming in the database hands each
 * booking's reminder to one of them, so it goes out once.
 */
@Injectable()
export class BookingReminderScheduler {
  private readonly logger = new Logger(BookingReminderScheduler.name);

  constructor(
    @Inject(IBookingRepository)
    private readonly bookingRepository: BookingRepository,
    private readonly notificationDispatchService: NotificationDispatchService,
    @InjectQueue(BOOKING_REMINDER_QUEUE)
    private readonly bookingReminderQueue: Queue<
      BookingReminderJobData,
      void,
      BookingReminderJobName
    >,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async scanUpcomingBookings(): Promise<void> {
    await this.sendDueReminders(new Date());
  }

  /** Sends the reminders due at `now`. */
  async sendDueReminders(now: Date): Promise<void> {
    const [customer, team, personal] = await Promise.all([
      this.claim('customer', now),
      this.claim('team', now),
      this.claim('personal', now),
    ]);

    await Promise.all([
      this.queueEmails(BOOKING_REMINDER_JOBS.CUSTOMER, customer),
      this.queueEmails(BOOKING_REMINDER_JOBS.TEAM, team),
      ...personal.map((reminder) => this.notifyInApp(reminder, now)),
    ]);
  }

  private async claim(
    kind: BookingReminderKind,
    now: Date,
  ): Promise<ClaimedBookingReminder[]> {
    const result = await this.bookingRepository.claimDueReminders({
      kind,
      now,
      graceMinutes: REMINDER_GRACE_MINUTES,
    });

    if (!result.ok) {
      this.logger.warn(
        `Failed to claim due ${kind} booking reminders: ${JSON.stringify(result.error)}`,
      );
      return [];
    }
    return result.value;
  }

  private async queueEmails(
    name: BookingReminderJobName,
    reminders: ClaimedBookingReminder[],
  ): Promise<void> {
    if (reminders.length === 0) return;

    try {
      await this.bookingReminderQueue.addBulk(
        reminders.map(({ booking }) => ({
          name,
          data: {
            bookingId: booking.id,
            bookingStartTime: booking.bookingStartTime,
          },
        })),
      );
    } catch (cause) {
      // the bookings are already marked reminded, so these are lost
      this.logger.error(
        `Failed to queue ${reminders.length} ${name} jobs: ${String(cause)}`,
      );
    }
  }

  private async notifyInApp(
    { booking }: ClaimedBookingReminder,
    now: Date,
  ): Promise<void> {
    if (!booking.userId) return;

    const startsIn = startsInText(booking.bookingStartTime, now);

    // dispatch() logs and swallows its own failures
    await this.notificationDispatchService.dispatch({
      userId: booking.userId,
      businessId: booking.businessId,
      kind: 'booking',
      iconClassName: NOTIFICATION_ICON_CLASS_NAMES.booking,
      title: 'Upcoming appointment',
      message: `${booking.serviceSnapshot.title} starts ${startsIn}.`,
      body: [
        `Booking ${booking.bookingId} (${booking.serviceSnapshot.title}) is scheduled to start ${startsIn}.`,
      ],
      href: BOOKINGS_HREF,
      isReminder: true,
    });
  }
}

/** "in 10 minutes", "in 1 hour", from the time actually left rather than the member's setting. */
function startsInText(bookingStartTime: string, now: Date): string {
  const minutes = Math.max(
    1,
    Math.round((Date.parse(bookingStartTime) - now.getTime()) / 60_000),
  );
  if (minutes === 60) return 'in 1 hour';
  return `in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
}

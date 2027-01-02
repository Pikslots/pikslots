import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { IClassSessionRepository } from '@pikslots/domain';
import type {
  BookingCustomerEvent,
  ClassSession,
  ClassSessionGuestSummary,
  ClassSessionRepository,
} from '@pikslots/domain';
import { Queue } from 'bullmq';
import type {
  BookingCustomerNotificationJobData,
  BookingCustomerNotificationSnapshot,
} from '../../../shared/queue/jobs';
import { BOOKING_CUSTOMER_NOTIFICATION_QUEUE } from '../../../shared/queue/jobs/pikslot.events';

/**
 * Emails the guests of a class session the team changed, cancelled or deleted, with one
 * job per guest so a failed email is retried without repeating the others.
 * The queue's worker applies the business's switches and skips guests with no
 * email address.
 *
 * Call it once the change is saved: a failure here is logged, not returned,
 * since the change itself stands.
 */
@Injectable()
export class ClassSessionGuestNotifications {
  private readonly logger = new Logger(ClassSessionGuestNotifications.name);

  constructor(
    @Inject(IClassSessionRepository)
    private readonly classSessionRepository: ClassSessionRepository,
    @InjectQueue(BOOKING_CUSTOMER_NOTIFICATION_QUEUE)
    private readonly customerQueue: Queue<
      BookingCustomerNotificationJobData,
      void,
      BookingCustomerEvent
    >,
  ) {}

  /** Tells the guests who were already booked; one added in the same edit never had the old details. */
  async changed(session: ClassSession, previous: ClassSession): Promise<void> {
    await this.notify('booking_updated', session, previous);
  }

  /** Pass the session as it was before the edit that cancelled it, for the same reason. */
  async cancelled(session: ClassSession): Promise<void> {
    await this.notify('booking_cancelled', session);
  }

  private async notify(
    event: Exclude<BookingCustomerEvent, 'booking_created'>,
    session: ClassSession,
    previous?: ClassSession,
  ): Promise<void> {
    if (session.hasStarted()) return;

    try {
      const found = await this.classSessionRepository.findGuestSummaries(
        session.id,
      );
      if (!found.ok) throw new Error(found.error.message);

      const bookedOn = previous ?? session;
      const guests = found.value.filter((guest) =>
        bookedOn.guestCustomerIds.includes(guest.customerId),
      );
      if (guests.length === 0) return;

      await this.customerQueue.addBulk(
        guests.map((guest) => ({
          name: event,
          data: {
            event,
            businessId: session.businessId,
            actor: 'team' as const,
            booking: toGuestSnapshot(session, guest),
            ...(previous && { previous: toGuestSnapshot(previous, guest) }),
          },
        })),
      );
    } catch (cause) {
      this.logger.warn(
        `failed to queue the ${event} emails for class session ${session.id}: ${String(cause)}`,
      );
    }
  }
}

function toGuestSnapshot(
  session: ClassSession,
  guest: ClassSessionGuestSummary,
): BookingCustomerNotificationSnapshot {
  return {
    bookingRef: guest.bookingRef,
    bookingStartTime: session.startTime,
    bookingEndTime: session.endTime,
    serviceTitle: session.title,
    price: session.cost,
    userId: session.userId,
    customerId: guest.customerId,
    isClass: true,
  };
}

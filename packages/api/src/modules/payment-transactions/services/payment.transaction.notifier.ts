import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  IBookingRepository,
  IBusinessRepository,
  IClassSessionRepository,
} from '@pikslots/domain';
import type {
  BookingCustomerEvent,
  BookingRepository,
  BookingTeamEvent,
  Business,
  BusinessRepository,
  ClassSessionRepository,
  PaymentTransaction,
} from '@pikslots/domain';
import { Queue } from 'bullmq';
import type { Env } from '../../../shared/config/env';
import {
  emailFormatOf,
  formatEmailMoney,
} from '../../../shared/email/email.format';
import { PikslotEmailService } from '../../../shared/email/pikslot.email.service';
import {
  BOOKING_CUSTOMER_NOTIFICATION_QUEUE,
  BOOKING_TEAM_NOTIFICATION_QUEUE,
} from '../../../shared/queue/jobs/pikslot.events';
import {
  toBookingCustomerNotificationSnapshot,
  toBookingTeamNotificationSnapshot,
  type BookingCustomerNotificationJobData,
  type BookingCustomerNotificationPayment,
  type BookingCustomerNotificationSnapshot,
  type BookingTeamNotificationJobData,
} from '../../../shared/queue/jobs';
import { NotificationDispatchService } from '../../../shared/realtime/notification.dispatch.service';
import { NOTIFICATION_ICON_CLASS_NAMES } from '../../../shared/realtime/notification.dispatch.types';

/** The booking page host of a business, e.g. `https://joes.pikslots.com/`. */
export function bookingPageUrl(
  frontendPublicUrl: string,
  slug: string,
): string {
  const url = new URL(frontendPublicUrl);
  const rootHost = url.hostname.replace(/^app\./, '');
  url.hostname = `${slug}.${rootHost}`;
  url.pathname = '/';
  url.search = '';
  url.hash = '';
  return url.toString();
}

/**
 * Who hears about a payment transaction: the customer (confirmation with a
 * "Paid" line, or "your payment didn't go through") and the team. Notices to
 * the business owner go through PaymentOwnerNotifier.
 */
@Injectable()
export class PaymentTransactionNotifier {
  private readonly logger = new Logger(PaymentTransactionNotifier.name);

  constructor(
    @Inject(IBusinessRepository)
    private readonly businesses: BusinessRepository,
    @Inject(IBookingRepository)
    private readonly bookings: BookingRepository,
    @Inject(IClassSessionRepository)
    private readonly classSessions: ClassSessionRepository,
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
    private readonly email: PikslotEmailService,
    private readonly notifications: NotificationDispatchService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /**
   * The payment went through. When payment was required, the booking's
   * confirmation was held back until now: it goes out with a "Paid" line,
   * and the team hears about the new booking. Otherwise the team is told the
   * booking was paid.
   */
  async paymentSucceeded(payment: PaymentTransaction): Promise<void> {
    try {
      if (payment.holdsSlot) await this.sendHeldConfirmations(payment);
      else
        await this.notifications.dispatch({
          kind: 'payment',
          iconClassName: NOTIFICATION_ICON_CLASS_NAMES.payment,
          businessId: payment.businessId,
          title: 'Payment received',
          message: `${payment.amount} ${payment.currency} for booking ${payment.bookingRef}`,
          href: '/home/settings/payments/payments-history',
        });
    } catch (cause) {
      this.logger.warn(
        `Failed to send notifications for payment ${payment.id}: ${String(cause)}`,
      );
    }
  }

  /** The payment was cancelled or expired. Emails the customer, if they gave an email. */
  async paymentFailed(
    payment: PaymentTransaction,
    released: boolean,
  ): Promise<void> {
    const to = payment.contact.email?.trim();
    if (!to) return;
    try {
      const business = await this.business(payment.businessId);
      if (!business) return;
      const title = await this.targetTitle(payment);
      await this.email.sendEmail({
        to,
        subject: released
          ? `Booking ${payment.bookingRef} was cancelled: payment didn't go through`
          : `Your payment for booking ${payment.bookingRef} didn't go through`,
        template: 'payment-failed',
        fromName:
          business.notificationCustomization.emailSenderName || business.name,
        context: {
          firstName: payment.contact.firstName,
          businessName: business.name,
          serviceName: title,
          bookingRef: payment.bookingRef,
          amount: formatEmailMoney(
            payment.amount,
            payment.currency,
            emailFormatOf(business, 'customer').locale,
          ),
          released,
          bookingPageUrl: bookingPageUrl(
            this.config.get('FRONTEND_PUBLIC_URL', { infer: true }),
            business.slug,
          ),
          signature: business.notificationCustomization.emailSignature,
        },
      });
    } catch (cause) {
      this.logger.warn(
        `Failed to email the customer about payment ${payment.id}: ${String(cause)}`,
      );
    }
  }

  // ── Helpers ─────────────────────────────────────────────────────────────────

  private async business(id: string): Promise<Business | null> {
    const found = await this.businesses.findById(id);
    return found.ok ? found.value : null;
  }

  private paymentLine(
    payment: PaymentTransaction,
  ): BookingCustomerNotificationPayment {
    return {
      amount: payment.amount,
      currency: payment.currency,
      kind: payment.kind,
      status: payment.status === 'waiting_for_capture' ? 'authorized' : 'paid',
    };
  }

  private async targetTitle(payment: PaymentTransaction): Promise<string> {
    if (payment.target.kind === 'booking') {
      const booking = await this.bookings.findById(payment.target.bookingId);
      return booking.ok && booking.value
        ? booking.value.serviceSnapshot.title
        : 'your booking';
    }
    const session = await this.classSessions.findById(
      payment.target.classSessionId,
    );
    return session.ok && session.value ? session.value.title : 'your class';
  }

  private async sendHeldConfirmations(
    payment: PaymentTransaction,
  ): Promise<void> {
    const business = await this.business(payment.businessId);
    if (!business) return;
    const recipientEmail = payment.contact.email?.trim();
    const recipient = recipientEmail
      ? {
          email: recipientEmail,
          firstName: payment.contact.firstName,
          lastName: payment.contact.lastName,
        }
      : undefined;

    let customerSnapshot: BookingCustomerNotificationSnapshot;
    let teamData: BookingTeamNotificationJobData;

    if (payment.target.kind === 'booking') {
      const found = await this.bookings.findById(payment.target.bookingId);
      if (!found.ok || !found.value) return;
      const booking = found.value;
      customerSnapshot = toBookingCustomerNotificationSnapshot(booking);
      teamData = {
        event: 'booking_created',
        businessId: booking.businessId,
        actorUserId: null,
        booking: toBookingTeamNotificationSnapshot(booking),
      };
    } else {
      const found = await this.classSessions.findById(
        payment.target.classSessionId,
      );
      if (!found.ok || !found.value) return;
      const session = found.value;
      customerSnapshot = {
        bookingRef: payment.bookingRef,
        bookingStartTime: session.startTime,
        bookingEndTime: session.endTime,
        serviceTitle: session.title,
        price: session.cost,
        userId: session.userId,
        customerId: payment.target.customerId,
        isClass: true,
      };
      teamData = {
        event: 'booking_created',
        businessId: business.id,
        actorUserId: null,
        booking: {
          id: session.id,
          isClass: true,
          bookingId: payment.bookingRef,
          bookingStartTime: session.startTime,
          bookingEndTime: session.endTime,
          serviceTitle: session.title,
          userId: session.userId,
          customerId: payment.target.customerId,
        },
      };
    }

    // Only to the address the guest typed, as for an unpaid booking
    if (recipient)
      await this.customerQueue.add('booking_created', {
        event: 'booking_created',
        businessId: business.id,
        booking: customerSnapshot,
        recipient,
        payment: this.paymentLine(payment),
      });
    await this.teamQueue.add('booking_created', teamData);
  }
}

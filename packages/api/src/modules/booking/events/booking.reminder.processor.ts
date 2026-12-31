import { Inject, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import {
  IBookingRepository,
  IBusinessRepository,
  ICustomerRepository,
  IUserRepository,
} from '@pikslots/domain';
import type {
  Booking,
  BookingRemindersTime,
  BookingRepository,
  Business,
  BusinessRepository,
  Customer,
  CustomerRepository,
  User,
  UserRepository,
} from '@pikslots/domain';
import type { Env } from '../../../shared/config/env';
import { CustomerManageBookingTokenService } from '../../../shared/customer-manage-booking/customer.manage.booking.token.service';
import {
  emailFormatOf,
  formatEmailDateTimeRange,
} from '../../../shared/email/email.format';
import { PikslotEmailService } from '../../../shared/email/pikslot.email.service';
import type {
  BookingReminderJob,
  BookingReminderJobData,
} from '../../../shared/queue/jobs';
import {
  BOOKING_REMINDER_JOBS,
  toBookingCustomerNotificationSnapshot,
  toBookingTeamNotificationSnapshot,
} from '../../../shared/queue/jobs';
import { BOOKING_REMINDER_QUEUE } from '../../../shared/queue/jobs/pikslot.events';
import { buildCustomerManageBookingNote } from './booking.customer.notification.content';
import { formatTimeRange } from './booking.team.notification.content';
import { customerManageBookingUrlFor } from './customer.manage.booking.url';
import { teamBookingUrl } from './team.booking.url';

/**
 * Sends the reminders the reminder task claimed: one to the booking's
 * customer, one to the assigned team member. Each follows the business's
 * setting in Settings → Notifications, read again here in case it changed
 * since the claim.
 *
 * Only email is sent. A reminder set to SMS is skipped until SMS exists.
 *
 * There is one recipient per job, so a failed load or send throws and BullMQ
 * retries the job without anyone getting the email twice.
 */
@Processor(BOOKING_REMINDER_QUEUE)
export class BookingReminderProcessor extends WorkerHost {
  private readonly logger = new Logger(BookingReminderProcessor.name);

  constructor(
    @Inject(IBookingRepository)
    private readonly bookingRepository: BookingRepository,
    @Inject(IBusinessRepository)
    private readonly businessRepository: BusinessRepository,
    @Inject(ICustomerRepository)
    private readonly customerRepository: CustomerRepository,
    @Inject(IUserRepository)
    private readonly userRepository: UserRepository,
    private readonly emailService: PikslotEmailService,
    private readonly customerManageBookingTokens: CustomerManageBookingTokenService,
    private readonly configService: ConfigService<Env, true>,
  ) {
    super();
  }

  async process(job: BookingReminderJob): Promise<void> {
    const booking = await this.loadBooking(job.data);
    if (!booking) return;

    const businessResult = await this.businessRepository.findById(
      booking.businessId,
    );
    if (!businessResult.ok)
      throw new Error(JSON.stringify(businessResult.error));
    const business = businessResult.value;
    if (!business) return;

    const forCustomer = job.name === BOOKING_REMINDER_JOBS.CUSTOMER;
    const setting = forCustomer
      ? business.customerNotifications.bookingRemindersTime
      : business.teamNotifications.bookingRemindersTime;
    if (!this.sendsEmail(setting, booking)) return;

    const sent = forCustomer
      ? await this.remindCustomer(booking, business)
      : await this.remindTeamMember(booking, business);

    if (sent && !sent.ok) throw new Error(sent.error.message);
  }

  /** The booking, or null when it no longer needs the reminder that was claimed. */
  private async loadBooking(
    data: BookingReminderJobData,
  ): Promise<Booking | null> {
    const result = await this.bookingRepository.findById(data.bookingId);
    if (!result.ok) throw new Error(JSON.stringify(result.error));

    const booking = result.value; // null once deleted
    if (!booking) return null;
    if (booking.status !== 'confirmed') return null; // cancelled, or otherwise no longer expected, since the claim
    if (
      Date.parse(booking.bookingStartTime) !== Date.parse(data.bookingStartTime)
    )
      return null; // moved since the claim; the new time gets its own reminder

    return booking;
  }

  private sendsEmail(setting: BookingRemindersTime, booking: Booking): boolean {
    if (!setting.active) return false;
    if (setting.type !== 'email') {
      this.logger.debug(
        `reminder for booking ${booking.bookingId} is set to ${setting.type}, which isn't sent yet; skipping`,
      );
      return false;
    }
    return true;
  }

  private async remindCustomer(booking: Booking, business: Business) {
    const customer = await this.loadCustomer(booking.customerId);
    const email = customer?.email?.trim();
    if (!customer || !email) {
      this.logger.debug(
        `no email for the customer of booking ${booking.bookingId}; skipping`,
      );
      return null;
    }

    const snapshot = toBookingCustomerNotificationSnapshot(booking);
    const format = emailFormatOf(business, 'customer');
    const timeRange = formatEmailDateTimeRange(snapshot, format);
    const teamMember = await this.loadUser(booking.userId);
    const manageUrl = customerManageBookingUrlFor({
      booking: snapshot,
      business,
      tokens: this.customerManageBookingTokens,
      frontendUrl: this.configService.get('FRONTEND_PUBLIC_URL', {
        infer: true,
      }),
    });

    return this.emailService.sendEmail({
      to: email,
      subject: `Reminder: your booking at ${business.name} — ${booking.bookingId}`,
      template: 'booking-reminder',
      fromName: senderName(business),
      context: {
        firstName: customer.name.firstName,
        intro: `This is a reminder of your booking for ${booking.serviceSnapshot.title} at ${business.name} on ${timeRange}.`,
        bookingRef: booking.bookingId,
        serviceName: booking.serviceSnapshot.title,
        timeRange,
        teamMemberName: teamMember ? fullName(teamMember.name) : '',
        businessName: business.name,
        customerManageBookingUrl: manageUrl,
        customerManageBookingNote: manageUrl
          ? buildCustomerManageBookingNote({
              bookingStartTime: booking.bookingStartTime,
              setup: business.bookingSetup,
              cancellationPolicy: business.bookingPolicies.cancellationPolicy,
              businessName: business.name,
              format,
            })
          : '',
        signature: business.notificationCustomization.emailSignature,
      },
    });
  }

  private async remindTeamMember(booking: Booking, business: Business) {
    const member = await this.loadUser(booking.userId);
    // a member who chose "None" in their own notifications gets no team emails
    if (
      !member ||
      !member.isNotifiable ||
      !member.email ||
      !member.wantsBookingNotification({ isAssignee: true })
    )
      return null;

    const customer = await this.loadCustomer(booking.customerId);
    const customerName = (customer && fullName(customer.name)) || 'A customer';
    const snapshot = toBookingTeamNotificationSnapshot(booking);
    const timeRange = formatTimeRange(
      snapshot,
      emailFormatOf(business, 'team'),
    );
    const heading = 'Upcoming booking';

    return this.emailService.sendEmail({
      to: member.email,
      subject: `${heading} — ${booking.bookingId}`,
      template: 'booking-team-notification',
      fromName: senderName(business),
      context: {
        firstName: member.name.firstName,
        heading,
        intro: `This is a reminder of ${customerName}'s ${booking.serviceSnapshot.title} booking with you on ${timeRange}.`,
        bookingRef: booking.bookingId,
        serviceName: booking.serviceSnapshot.title,
        timeRange,
        previousTimeRange: '',
        teamMemberName: fullName(member.name),
        customerName,
        businessName: business.name,
        bookingUrl: teamBookingUrl(
          this.configService.get('FRONTEND_PUBLIC_URL', { infer: true }),
          snapshot,
        ),
        signature: business.notificationCustomization.emailSignature,
      },
    });
  }

  private async loadCustomer(customerId: string): Promise<Customer | null> {
    const result = await this.customerRepository.findById(customerId);
    if (!result.ok) throw new Error(JSON.stringify(result.error));
    return result.value;
  }

  private async loadUser(userId: string | null): Promise<User | null> {
    if (!userId) return null;
    const result = await this.userRepository.findById(userId);
    if (!result.ok) throw new Error(JSON.stringify(result.error));
    return result.value;
  }
}

function senderName(business: Business): string {
  return business.notificationCustomization.emailSenderName || business.name;
}

function fullName(name: { firstName: string; lastName: string }): string {
  return `${name.firstName} ${name.lastName}`.trim();
}

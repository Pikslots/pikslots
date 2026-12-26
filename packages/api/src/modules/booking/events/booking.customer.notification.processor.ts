import { Inject, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import {
  IBusinessRepository,
  ICustomerRepository,
  IUserRepository,
  offersCustomerManageBookingLink,
} from '@pikslots/domain';
import type {
  Business,
  BusinessRepository,
  CustomerRepository,
  UserRepository,
} from '@pikslots/domain';
import { formatIsoInTimezone } from '@pikslots/datetime';
import type { Env } from 'src/shared/config/env';
import { buildCustomerManageBookingUrl } from 'src/shared/customer-manage-booking/customer.manage.booking.link';
import { CustomerManageBookingTokenService } from 'src/shared/customer-manage-booking/customer.manage.booking.token.service';
import { PikslotEmailService } from 'src/shared/email/pikslot.email.service';
import type {
  BookingCustomerNotificationJob,
  BookingCustomerNotificationJobData,
  BookingCustomerNotificationRecipient,
} from 'src/shared/queue/jobs';
import { paidLine } from 'src/shared/queue/jobs';
import { BOOKING_CUSTOMER_NOTIFICATION_QUEUE } from 'src/shared/queue/jobs/pikslot.events';
import {
  buildBookingCustomerUpdateContent,
  buildCustomerManageBookingNote,
  formatCustomerDate,
} from './booking.customer.notification.content';

/**
 * Emails the customer when their booking is created, changed or cancelled.
 * Gated by the business's customer notification switches.
 *
 * There is one recipient, so a failed load or send throws and BullMQ retries
 * the job without anyone getting the email twice.
 */
@Processor(BOOKING_CUSTOMER_NOTIFICATION_QUEUE)
export class BookingCustomerNotificationProcessor extends WorkerHost {
  private readonly logger = new Logger(
    BookingCustomerNotificationProcessor.name,
  );

  constructor(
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

  async process(job: BookingCustomerNotificationJob): Promise<void> {
    const data = job.data;

    const businessResult = await this.businessRepository.findById(
      data.businessId,
    );
    if (!businessResult.ok)
      throw new Error(JSON.stringify(businessResult.error));

    const business = businessResult.value;
    if (!business || !business.shouldNotifyCustomer(data.event)) return;

    const recipient = data.recipient ?? (await this.loadCustomer(data));
    if (!recipient) return;

    const teamMemberName = await this.resolveTeamMemberName(
      data.booking.userId,
    );

    const sent =
      data.event === 'booking_created'
        ? await this.sendConfirmation(data, business, recipient, teamMemberName)
        : await this.sendUpdate(data, business, recipient, teamMemberName);

    if (!sent.ok) throw new Error(sent.error.message);
  }

  private sendConfirmation(
    data: BookingCustomerNotificationJobData,
    business: Business,
    recipient: BookingCustomerNotificationRecipient,
    teamMemberName: string,
  ) {
    const { booking } = data;
    const timeZone = business.locationDetails.timeZone;
    const kind = booking.isClass ? 'class booking' : 'booking';
    const manageUrl = this.customerManageBookingUrl(data, business);

    return this.emailService.sendEmail({
      to: recipient.email,
      subject: `Your ${kind} is confirmed — ${booking.bookingRef}`,
      template: 'booking-confirmation',
      fromName: senderName(business),
      context: {
        firstName: recipient.firstName,
        isTeamMember: false,
        isClass: booking.isClass,
        guestFullName: fullName(recipient),
        businessName: business.name,
        serviceName: booking.serviceTitle,
        bookingRef: booking.bookingRef,
        bookingDate: formatCustomerDate(booking, timeZone),
        startTime: formatIsoInTimezone(
          booking.bookingStartTime,
          timeZone,
          'h:mm a',
        ),
        endTime: formatIsoInTimezone(
          booking.bookingEndTime,
          timeZone,
          'h:mm a',
        ),
        teamMemberName,
        price: booking.price / 100,
        currency: business.locationDetails.currency,
        paid: data.payment ? paidLine(data.payment) : '',
        customerManageBookingUrl: manageUrl,
        customerManageBookingNote: manageUrl ? manageNote(data, business) : '',
        signature: business.notificationCustomization.emailSignature,
      },
    });
  }

  private async sendUpdate(
    data: BookingCustomerNotificationJobData,
    business: Business,
    recipient: BookingCustomerNotificationRecipient,
    teamMemberName: string,
  ) {
    const event = data.event as 'booking_updated' | 'booking_cancelled';
    const previousUserId = data.previous?.userId ?? null;
    const previousTeamMemberName =
      data.previous && previousUserId !== data.booking.userId
        ? await this.resolveTeamMemberName(previousUserId)
        : teamMemberName;

    const content = buildBookingCustomerUpdateContent({
      event,
      booking: data.booking,
      previous: data.previous,
      businessName: business.name,
      teamMemberName,
      previousTeamMemberName,
      timeZone: business.locationDetails.timeZone,
    });
    const manageUrl =
      event === 'booking_cancelled'
        ? ''
        : this.customerManageBookingUrl(data, business);

    return this.emailService.sendEmail({
      to: recipient.email,
      subject: content.subject,
      template: 'booking-customer-update',
      fromName: senderName(business),
      context: {
        firstName: recipient.firstName,
        intro: content.intro,
        isClass: data.booking.isClass,
        isCancelled: event === 'booking_cancelled',
        bookingRef: data.booking.bookingRef,
        serviceName: data.booking.serviceTitle,
        previousServiceName: content.previousServiceName,
        timeRange: content.timeRange,
        previousTimeRange: content.previousTimeRange,
        teamMemberName,
        previousTeamMemberName: content.previousTeamMemberName,
        businessName: business.name,
        customerManageBookingUrl: manageUrl,
        customerManageBookingNote: manageUrl ? manageNote(data, business) : '',
        signature: business.notificationCustomization.emailSignature,
      },
    });
  }

  /**
   * The "Manage booking" button's link, or empty when the business lets
   * customers neither reschedule nor cancel. Class bookings have no manage
   * page yet. Each email gets a link for the booking's current time, so a
   * reschedule leaves only the newest email's link working.
   */
  private customerManageBookingUrl(
    data: BookingCustomerNotificationJobData,
    business: Business,
  ): string {
    const { booking } = data;
    if (booking.isClass || !booking.bookingId) return '';
    if (!offersCustomerManageBookingLink(business.bookingSetup)) return '';

    const token = this.customerManageBookingTokens.sign({
      bookingId: booking.bookingId,
      businessId: data.businessId,
      bookingStartTime: booking.bookingStartTime,
      bookingEndTime: booking.bookingEndTime,
    });
    const frontendUrl = this.configService.get('FRONTEND_PUBLIC_URL', {
      infer: true,
    });
    return buildCustomerManageBookingUrl(frontendUrl, business.slug, token);
  }

  /** The customer's saved name and email, or null when there is no one to write to. */
  private async loadCustomer(
    data: BookingCustomerNotificationJobData,
  ): Promise<BookingCustomerNotificationRecipient | null> {
    const result = await this.customerRepository.findById(
      data.booking.customerId,
    );
    if (!result.ok) throw new Error(JSON.stringify(result.error));

    const customer = result.value;
    const email = customer?.email?.trim();
    if (!customer || !email) {
      this.logger.debug(
        `no email for the customer of booking ${data.booking.bookingRef}; skipping`,
      );
      return null;
    }

    return {
      email,
      firstName: customer.name.firstName,
      lastName: customer.name.lastName,
    };
  }

  /** Empty when unassigned or the member can't be loaded; the email hides the row. */
  private async resolveTeamMemberName(userId: string | null): Promise<string> {
    if (!userId) return '';
    const result = await this.userRepository.findById(userId);
    if (!result.ok || !result.value) return '';
    return fullName(result.value.name);
  }
}

/** How late the customer can still use the "Manage booking" button. */
function manageNote(
  data: BookingCustomerNotificationJobData,
  business: Business,
): string {
  return buildCustomerManageBookingNote({
    bookingStartTime: data.booking.bookingStartTime,
    setup: business.bookingSetup,
    cancellationPolicy: business.bookingPolicies.cancellationPolicy,
    businessName: business.name,
    timeZone: business.locationDetails.timeZone,
  });
}

function senderName(business: Business): string {
  return business.notificationCustomization.emailSenderName || business.name;
}

function fullName(name: { firstName: string; lastName: string }): string {
  return `${name.firstName} ${name.lastName}`.trim();
}

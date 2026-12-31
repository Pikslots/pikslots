import { Inject, Logger } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import {
  IBusinessRepository,
  ICustomerRepository,
  IUserRepository,
} from '@pikslots/domain';
import type {
  Business,
  BusinessRepository,
  CustomerRepository,
  User,
  UserRepository,
} from '@pikslots/domain';
import { PikslotEmailService } from '../../../shared/email/pikslot.email.service';
import { NotificationDispatchService } from '../../../shared/realtime/notification.dispatch.service';
import { NOTIFICATION_ICON_CLASS_NAMES } from '../../../shared/realtime/notification.dispatch.types';
import type {
  BookingTeamNotificationJob,
  BookingTeamNotificationJobData,
} from '../../../shared/queue/jobs';
import { BOOKING_TEAM_NOTIFICATION_QUEUE } from '../../../shared/queue/jobs/pikslot.events';
import {
  buildBookingTeamNotificationContent,
  formatTeamDate,
  formatTimeRange,
  isRescheduled,
} from './booking.team.notification.content';

const BOOKINGS_HREF = '/home/bookings';

/**
 * Fans a booking create / update / cancel out to the business's team over
 * websocket + email. Gated first by the business's team notification toggles,
 * then by each user's notificationMode (all / focus / none).
 *
 * Only loading the business or team throws (so BullMQ retries). Per-recipient
 * failures are logged and skipped — rethrowing would re-notify everyone who
 * already received it.
 */
@Processor(BOOKING_TEAM_NOTIFICATION_QUEUE)
export class BookingTeamNotificationProcessor extends WorkerHost {
  private readonly logger = new Logger(BookingTeamNotificationProcessor.name);

  constructor(
    @Inject(IBusinessRepository)
    private readonly businessRepository: BusinessRepository,
    @Inject(IUserRepository)
    private readonly userRepository: UserRepository,
    @Inject(ICustomerRepository)
    private readonly customerRepository: CustomerRepository,
    private readonly notificationDispatchService: NotificationDispatchService,
    private readonly emailService: PikslotEmailService,
  ) {
    super();
  }

  async process(job: BookingTeamNotificationJob): Promise<void> {
    const data = job.data;

    const businessResult = await this.businessRepository.findById(
      data.businessId,
    );
    if (!businessResult.ok)
      throw new Error(JSON.stringify(businessResult.error));

    const business = businessResult.value;
    if (!business || !business.shouldNotifyTeam(data.event)) return;

    const usersResult = await this.userRepository.findAllByBusiness(
      data.businessId,
    );
    if (!usersResult.ok) throw new Error(JSON.stringify(usersResult.error));

    const team = usersResult.value;

    const customerName = await this.resolveCustomerName(
      data.booking.customerId,
    );

    const teamMemberName = resolveTeamMemberName(team, data.booking.userId);

    const assigneeIds = new Set(
      [data.booking.userId, data.previous?.userId].filter(
        (id): id is string => !!id,
      ),
    );

    const recipients = team.filter(
      (user) =>
        user.isNotifiable &&
        user.id !== data.actorUserId &&
        user.wantsBookingNotification({ isAssignee: assigneeIds.has(user.id) }),
    );

    await Promise.all(
      recipients.map((user) =>
        this.notifyTeamMember(
          user,
          data,
          business,
          customerName,
          teamMemberName,
        ),
      ),
    );

    await this.notifyExtraCCEmails(
      data,
      business,
      customerName,
      teamMemberName,
    );
  }

  private async notifyTeamMember(
    user: User,
    data: BookingTeamNotificationJobData,
    business: Business,
    customerName: string,
    teamMemberName: string,
  ): Promise<void> {
    const content = buildBookingTeamNotificationContent({
      event: data.event,
      booking: data.booking,
      previous: data.previous,
      recipientUserId: user.id,
      customerName,
      teamMemberName,
      timeZone: business.locationDetails.timeZone,
    });

    // dispatch() logs and swallows its own failures
    await this.notificationDispatchService.dispatch({
      userId: user.id,
      businessId: business.id,
      kind: 'booking',
      iconClassName: NOTIFICATION_ICON_CLASS_NAMES.booking,
      title: content.title,
      message: content.message,
      body: content.body,
      href: BOOKINGS_HREF,
    });

    if (user.email) {
      await this.sendEmail(
        user.email,
        user.name.firstName,
        content.title,
        content.message,
        data,
        business,
        customerName,
        teamMemberName,
      );
    }
  }

  private async notifyExtraCCEmails(
    data: BookingTeamNotificationJobData,
    business: Business,
    customerName: string,
    teamMemberName: string,
  ): Promise<void> {
    const ccEmails = business.teamNotifications.extraCCEmails;
    if (ccEmails.length === 0) return;

    const content = buildBookingTeamNotificationContent({
      event: data.event,
      booking: data.booking,
      previous: data.previous,
      recipientUserId: null,
      customerName,
      teamMemberName,
      timeZone: business.locationDetails.timeZone,
    });

    await Promise.all(
      ccEmails.map((email) =>
        this.sendEmail(
          email,
          'there',
          content.title,
          content.message,
          data,
          business,
          customerName,
          teamMemberName,
        ),
      ),
    );
  }

  private async sendEmail(
    to: string,
    firstName: string,
    heading: string,
    intro: string,
    data: BookingTeamNotificationJobData,
    business: Business,
    customerName: string,
    teamMemberName: string,
  ): Promise<void> {
    const timeZone = business.locationDetails.timeZone;
    const { emailSenderName, emailSignature } =
      business.notificationCustomization;

    const result = await this.emailService.sendEmail({
      to,
      subject: `${heading} — ${data.booking.bookingId}`,
      template: 'booking-team-notification',
      fromName: emailSenderName || business.name,
      context: {
        firstName,
        heading,
        intro,
        bookingRef: data.booking.bookingId,
        serviceName: data.booking.serviceTitle,
        bookingDate: formatTeamDate(data.booking, timeZone),
        timeRange: formatTimeRange(data.booking, timeZone),
        previousTimeRange: isRescheduled(data.booking, data.previous)
          ? formatTimeRange(data.previous!, timeZone)
          : '',
        teamMemberName,
        customerName,
        businessName: business.name,
        signature: emailSignature,
      },
    });

    if (!result.ok) {
      this.logger.warn(
        `failed to send team notification email to ${to} for booking id ${data.booking.bookingId}`,
      );
    }
  }

  private async resolveCustomerName(customerId: string): Promise<string> {
    const result = await this.customerRepository.findById(customerId);
    if (!result.ok || !result.value) return 'A customer';
    return fullName(result.value.name) || 'A customer';
  }
}

function resolveTeamMemberName(team: User[], userId: string | null): string {
  const member = userId ? team.find((user) => user.id === userId) : undefined;
  return member ? fullName(member.name) : 'Unassigned';
}

function fullName(name: { firstName: string; lastName: string }): string {
  return `${name.firstName} ${name.lastName}`.trim();
}

import { Inject, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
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
import type { Env } from '../../../shared/config/env';
import { emailFormatOf } from '../../../shared/email/email.format';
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
  formatTimeRange,
  isRescheduled,
} from './booking.team.notification.content';
import type { BookingTeamNotificationActor } from './booking.team.notification.content';
import { teamBookingPath, teamBookingUrl } from './team.booking.url';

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
    private readonly configService: ConfigService<Env, true>,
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
    const actor = resolveActor(team, data);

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
          actor,
        ),
      ),
    );

    await this.notifyExtraCCEmails(
      data,
      business,
      customerName,
      teamMemberName,
      actor,
    );
  }

  private async notifyTeamMember(
    user: User,
    data: BookingTeamNotificationJobData,
    business: Business,
    customerName: string,
    teamMemberName: string,
    actor: BookingTeamNotificationActor,
  ): Promise<void> {
    const content = buildBookingTeamNotificationContent({
      event: data.event,
      booking: data.booking,
      previous: data.previous,
      recipientUserId: user.id,
      actor,
      customerName,
      teamMemberName,
      format: emailFormatOf(business, 'team'),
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
      href: teamBookingPath(data.booking),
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
    actor: BookingTeamNotificationActor,
  ): Promise<void> {
    const ccEmails = business.teamNotifications.extraCCEmails;
    if (ccEmails.length === 0) return;

    const content = buildBookingTeamNotificationContent({
      event: data.event,
      booking: data.booking,
      previous: data.previous,
      recipientUserId: null,
      actor,
      customerName,
      teamMemberName,
      format: emailFormatOf(business, 'team'),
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
    const format = emailFormatOf(business, 'team');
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
        timeRange: formatTimeRange(data.booking, format),
        previousTimeRange: isRescheduled(data.booking, data.previous)
          ? formatTimeRange(data.previous!, format)
          : '',
        teamMemberName,
        customerName,
        businessName: business.name,
        bookingUrl: teamBookingUrl(
          this.configService.get('FRONTEND_PUBLIC_URL', { infer: true }),
          data.booking,
        ),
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

/**
 * Who made the change. A booking is created without a team member only from
 * the public page, and changed or cancelled without one only from the
 * customer's "Manage booking" link.
 */
function resolveActor(
  team: User[],
  data: BookingTeamNotificationJobData,
): BookingTeamNotificationActor {
  if (!data.actorUserId) return { kind: 'customer' };
  const member = team.find((user) => user.id === data.actorUserId);
  return { kind: 'team', name: member ? fullName(member.name) : '' };
}

function resolveTeamMemberName(team: User[], userId: string | null): string {
  const member = userId ? team.find((user) => user.id === userId) : undefined;
  return member ? fullName(member.name) : 'Unassigned';
}

function fullName(name: { firstName: string; lastName: string }): string {
  return `${name.firstName} ${name.lastName}`.trim();
}

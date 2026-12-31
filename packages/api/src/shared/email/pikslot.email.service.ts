import { MailerService } from '@nestjs-modules/mailer';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { err, ok, Result } from '@pikslots/domain';
import type { Env } from '../config/env';
import type { EmailSendingFailedError } from './errors';

export type EmailTemplateContextMap = {
  welcome: {
    firstName: string;
    email: string;
    role: string;
    acceptUrl: string;
  };
  'user-invite': {
    firstName: string;
    businessName: string;
    acceptUrl: string;
  };
  otp: {
    firstName: string;
    otp: string;
    otpExpiryInMins: number;
    intro?: string;
  };
  'booking-confirmation': {
    firstName: string;
    isTeamMember: boolean;
    /** A seat in a class session rather than a service appointment. */
    isClass?: boolean;
    guestFullName: string;
    businessName: string;
    serviceName: string;
    bookingRef: string;
    bookingDate: string;
    startTime: string;
    endTime: string;
    teamMemberName: string;
    price: number;
    currency: string;
    /** "Payment paid: 1500.00 RUB" when the booking was paid online; empty hides the row. */
    paid?: string;
    /** The "Manage booking" button's link; empty hides the button. */
    customerManageBookingUrl?: string;
    customerManageBookingNote?: string; // how late the booking can be changed online; shown with the button
    signature?: string; // business email signature, may be empty
  };
  /** A booking changed or cancelled, sent to the customer. */
  'booking-customer-update': {
    firstName: string;
    intro: string;
    isClass: boolean;
    isCancelled: boolean;
    bookingRef: string;
    serviceName: string;
    previousServiceName: string; // empty unless the service changed
    timeRange: string;
    previousTimeRange: string; // empty unless the booking was rescheduled
    teamMemberName: string; // empty hides the row
    previousTeamMemberName: string; // empty unless the team member changed
    businessName: string;
    /** The "Manage booking" button's link; empty hides the button. */
    customerManageBookingUrl?: string;
    customerManageBookingNote?: string; // how late the booking can be changed online; shown with the button
    signature: string; // business email signature, may be empty
  };
  /** A reminder before a booking starts, sent to the customer. */
  'booking-reminder': {
    firstName: string;
    intro: string;
    bookingRef: string;
    serviceName: string;
    timeRange: string;
    teamMemberName: string; // empty hides the row
    businessName: string;
    /** The "Manage booking" button's link; empty hides the button. */
    customerManageBookingUrl?: string;
    customerManageBookingNote?: string; // how late the booking can be changed online; shown with the button
    signature: string; // business email signature, may be empty
  };
  'booking-team-notification': {
    firstName: string;
    heading: string;
    intro: string;
    bookingRef: string;
    serviceName: string;
    bookingDate: string;
    timeRange: string;
    previousTimeRange: string; // empty unless the booking was rescheduled
    teamMemberName: string;
    customerName: string;
    businessName: string;
    signature: string; // business email signature, may be empty
  };
  /** A booking page payment didn't go through, sent to the customer. */
  'payment-failed': {
    firstName: string;
    businessName: string;
    serviceName: string;
    bookingRef: string;
    amount: string;
    currency: string;
    /** The booking was cancelled and its time freed, because payment was required. */
    released: boolean;
    bookingPageUrl: string;
    signature: string;
  };
  /** A notice about the business's payment connection, sent to the business owner. */
  'payment-notice': {
    firstName: string;
    heading: string;
    intro: string;
    actionUrl: string;
    actionLabel: string;
    businessName: string;
  };
  /** Asks the customer to review a booking labelled Completed. */
  'review-request': {
    firstName: string;
    businessName: string;
    serviceName: string;
    bookingDate: string; // in the business's time zone, e.g. "June 16, 2026"
    reviewUrl: string;
    ratingUrls: string[]; // five links that open the form with 1–5 stars picked
    signature: string; // business email signature, may be empty
  };
};

export type SupportedEmailTemplates = keyof EmailTemplateContextMap;

export interface SendEmailOptions<T extends SupportedEmailTemplates> {
  to: string;
  subject: string;
  template: T;
  context: EmailTemplateContextMap[T];
  fromName?: string; // display name override, keeps the configured MAIL_FROM address
}

@Injectable()
export class PikslotEmailService {
  constructor(
    private readonly mailerService: MailerService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async sendEmail<T extends SupportedEmailTemplates>(
    options: SendEmailOptions<T>,
  ): Promise<Result<void, EmailSendingFailedError>> {
    try {
      await this.mailerService.sendMail({
        to: options.to,
        ...(options.fromName ? { from: this.buildFrom(options.fromName) } : {}),
        subject: options.subject,
        template: options.template,
        context: options.context,
      });
      return ok(undefined);
    } catch (cause) {
      return err<EmailSendingFailedError>({
        kind: 'email_sending_failed',
        to: options.to,
        template: options.template,
        message: `Failed to send '${options.template}' email to ${options.to}`,
        timestamp: new Date(),
        cause,
      });
    }
  }

  /** MAIL_FROM may be a bare address or `Name <address>` — keep the address, swap the name. */
  private buildFrom(fromName: string): string {
    const configured = this.config.get('MAIL_FROM', { infer: true });
    const address = /<([^>]+)>/.exec(configured)?.[1] ?? configured;
    return `"${fromName.replace(/"/g, '')}" <${address}>`;
  }
}

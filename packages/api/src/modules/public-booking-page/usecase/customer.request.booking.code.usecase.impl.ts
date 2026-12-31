import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import { err, ok } from '@pikslots/domain';
import type {
  CustomerManageBookingCodeTooSoonError,
  CustomerManageBookingError,
  CustomerRequestBookingCodeCommand,
  CustomerRequestBookingCodeResult,
  CustomerRequestBookingCodeUseCase,
  Result,
} from '@pikslots/domain';
import { CUSTOMER_MANAGE_BOOKING_CODE_LIMITS } from '@pikslots/shared';
import { Queue } from 'bullmq';
import { CustomerManageBookingCodeService } from '../../../shared/cache/customer-manage-booking/customer.manage.booking.code.service';
import { EMAIL_JOBS } from '../../../shared/queue/jobs';
import type { EmailSendJobData } from '../../../shared/queue/jobs';
import { EMAIL_QUEUE } from '../../../shared/queue/jobs/pikslot.events';
import { CustomerManageBookingLoader } from './customer.manage.booking.loader';
import { maskEmail } from './mask.email';

/**
 * Emails the customer the code they type to confirm a reschedule or a
 * cancellation, so holding the link alone isn't enough to change the booking.
 */
@Injectable()
export class CustomerRequestBookingCodeUseCaseImpl implements CustomerRequestBookingCodeUseCase {
  constructor(
    private readonly loader: CustomerManageBookingLoader,
    private readonly codes: CustomerManageBookingCodeService,
    @InjectQueue(EMAIL_QUEUE)
    private readonly emailQueue: Queue<
      EmailSendJobData,
      void,
      typeof EMAIL_JOBS.SEND
    >,
  ) {}

  async execute(
    command: CustomerRequestBookingCodeCommand,
  ): Promise<
    Result<CustomerRequestBookingCodeResult, CustomerManageBookingError>
  > {
    const loaded = await this.loader.load(command.token);
    if (!loaded.ok) return err(loaded.error);
    const { booking, business, customer, customerEmail } = loaded.value;

    const state = this.loader.actionState(loaded.value, command.action);
    if (!state.allowed)
      return err(this.loader.notAllowed(command.action, state));

    const code = await this.codes.issue(booking.id, command.action);
    if (!code)
      return err<CustomerManageBookingCodeTooSoonError>({
        kind: 'customer_manage_booking_code_too_soon',
        message:
          'A code was just sent. Please wait a minute before asking again.',
        timestamp: new Date(),
      });

    const verb = command.action === 'reschedule' ? 'reschedule' : 'cancel';
    await this.emailQueue.add(EMAIL_JOBS.SEND, {
      to: customerEmail,
      subject: `Your code to ${verb} booking ${booking.bookingId}`,
      template: 'otp',
      fromName:
        business.notificationCustomization.emailSenderName || business.name,
      context: {
        firstName: customer?.name.firstName ?? '',
        otp: code,
        otpExpiryInMins: CUSTOMER_MANAGE_BOOKING_CODE_LIMITS.expiryInMins,
        intro: `Use the code below to ${verb} your booking ${booking.bookingId} at ${business.name}. If you didn't ask for it, you can ignore this email.`,
      },
    });

    return ok({ maskedEmail: maskEmail(customerEmail) });
  }
}

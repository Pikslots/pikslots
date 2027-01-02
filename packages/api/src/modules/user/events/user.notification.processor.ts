import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject, Logger } from '@nestjs/common';
import { formatIsoInTimezone } from '@pikslots/datetime';
import { IBusinessRepository } from '@pikslots/domain';
import type { BusinessRepository } from '@pikslots/domain';
import { PikslotEmailService } from '../../../shared/email/pikslot.email.service';
import type { UserNotificationJob } from '../../../shared/queue/jobs';
import { USER_NOTIFICATION_QUEUE } from '../../../shared/queue/jobs/pikslot.events';

const FALLBACK_TIME_ZONE = 'UTC';

/** The time where the business is, with the zone spelled out: "December 31, 2026 at 6:30 AM EST". */
const formatChangedAt = (iso: string, timeZone: string): string =>
  formatIsoInTimezone(iso, timeZone, "MMMM d, yyyy 'at' h:mm a ZZZZ");

/**
 * Emails a user about their own account. One recipient per job, so a failed
 * send throws and BullMQ retries it without anyone getting the email twice.
 */
@Processor(USER_NOTIFICATION_QUEUE)
export class UserNotificationProcessor extends WorkerHost {
  private readonly logger = new Logger(UserNotificationProcessor.name);

  constructor(
    @Inject(IBusinessRepository)
    private readonly businessRepository: BusinessRepository,
    private readonly emailService: PikslotEmailService,
  ) {
    super();
  }

  async process(job: UserNotificationJob): Promise<void> {
    const { email, firstName, businessId, changedAt } = job.data;
    const timeZone = await this.resolveTimeZone(businessId);

    const sent = await this.emailService.sendEmail({
      to: email,
      subject: 'Your Pikslots password was changed',
      template: 'password-changed',
      context: {
        firstName,
        email,
        changedAt: formatChangedAt(changedAt, timeZone),
      },
    });

    if (!sent.ok) throw new Error(sent.error.message);
  }

  /** Falls back to UTC rather than failing: the warning matters more than the zone it is written in. */
  private async resolveTimeZone(businessId: string | null): Promise<string> {
    if (!businessId) return FALLBACK_TIME_ZONE;

    const result = await this.businessRepository.findById(businessId);

    if (!result.ok) {
      this.logger.warn(
        `Could not load business ${businessId} for its time zone: ${result.error.message}`,
      );
      return FALLBACK_TIME_ZONE;
    }

    return result.value?.locationDetails.timeZone || FALLBACK_TIME_ZONE;
  }

  /** Runs after every failed attempt, including the ones BullMQ retries. */
  @OnWorkerEvent('failed')
  onFailed(job: UserNotificationJob | undefined, error: Error): void {
    this.logger.error(
      `Job ${job?.name} (${job?.id}) failed on attempt ${job?.attemptsMade}: ${error.message}`,
      error.stack,
    );
  }
}

import { Logger } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { EmailJob } from 'src/shared/queue/jobs';
import { EMAIL_QUEUE } from 'src/shared/queue/jobs/pikslot.events';
import { PikslotEmailService } from './pikslot.email.service';

/**
 * Sends the emails that use cases queue instead of sending themselves, so the
 * request answers without waiting for the mail server.
 *
 * A failed send throws and BullMQ retries the job. Failed jobs are removed
 * (see queue.config.ts), so the last failure is logged here.
 */
@Processor(EMAIL_QUEUE)
export class EmailProcessor extends WorkerHost {
  private readonly logger = new Logger(EmailProcessor.name);

  constructor(private readonly emailService: PikslotEmailService) {
    super();
  }

  async process(job: EmailJob): Promise<void> {
    const result = await this.emailService.sendEmail(job.data);

    if (result.ok) return;

    const isLastAttempt = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);

    if (isLastAttempt)
      this.logger.error(
        `Gave up sending '${job.data.template}' email after ${job.attemptsMade + 1} attempts`,
        result.error.cause instanceof Error
          ? result.error.cause.stack
          : undefined,
      );

    throw new Error(result.error.message);
  }
}

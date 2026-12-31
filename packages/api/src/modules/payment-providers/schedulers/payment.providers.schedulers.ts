import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Queue } from 'bullmq';
import { PAYMENT_PROVIDER_QUEUE } from '../../../shared/queue/jobs/pikslot.events';
import {
  PAYMENT_PROVIDER_JOBS,
  paymentProviderJobIds,
  type CheckTokensJobData,
} from '../../../shared/queue/jobs';

/**
 * The cron tick only queues a job with a fixed id, so when several API
 * instances run, each day's token check runs once.
 */
@Injectable()
export class PaymentProvidersSchedulers {
  private readonly logger = new Logger(PaymentProvidersSchedulers.name);

  constructor(
    @InjectQueue(PAYMENT_PROVIDER_QUEUE)
    private readonly queue: Queue<CheckTokensJobData, void, string>,
  ) {}

  /** Daily: OAuth tokens that expired or expire soon. */
  @Cron(CronExpression.EVERY_DAY_AT_9AM)
  async checkTokens(): Promise<void> {
    const day = new Date();
    day.setUTCHours(0, 0, 0, 0);
    const iso = day.toISOString();
    try {
      await this.queue.add(
        PAYMENT_PROVIDER_JOBS.CHECK_TOKENS,
        { day: iso },
        { jobId: paymentProviderJobIds.checkTokens(iso.slice(0, 10)) },
      );
    } catch (cause) {
      this.logger.warn(`Failed to queue the token check: ${String(cause)}`);
    }
  }
}

import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { IPaymentTransactionRepository } from '@pikslots/domain';
import type { PaymentTransactionRepository } from '@pikslots/domain';
import { Queue } from 'bullmq';
import { PAYMENT_TRANSACTION_QUEUE } from '../../../shared/queue/jobs/pikslot.events';
import {
  PAYMENT_TRANSACTION_JOBS,
  paymentTransactionJobIds,
  type PaymentTransactionIdJobData,
} from '../../../shared/queue/jobs';

const BATCH_SIZE = 500;

/**
 * The cron tick only queues jobs with fixed ids, so when several API
 * instances run, each transaction is synced once.
 */
@Injectable()
export class PaymentTransactionsSchedulers {
  private readonly logger = new Logger(PaymentTransactionsSchedulers.name);

  constructor(
    @Inject(IPaymentTransactionRepository)
    private readonly payments: PaymentTransactionRepository,
    @InjectQueue(PAYMENT_TRANSACTION_QUEUE)
    private readonly queue: Queue<PaymentTransactionIdJobData, void, string>,
  ) {}

  /**
   * Every 5 minutes: payments still pending past their hold, in case a
   * webhook was missed or never set up (API-key mode). The expiry job
   * re-fetches each one, and releases the booking if it wasn't paid.
   */
  @Cron(CronExpression.EVERY_5_MINUTES)
  async reconcile(): Promise<number> {
    let queued = 0;
    let afterId: string | null = null;
    try {
      for (;;) {
        const batch = await this.payments.findExpiredPending({
          before: new Date(),
          afterId,
          limit: BATCH_SIZE,
        });
        if (!batch.ok) {
          this.logger.warn(
            `Failed to scan pending payments: ${JSON.stringify(batch.error)}`,
          );
          break;
        }
        if (batch.value.length === 0) break;
        await this.queue.addBulk(
          batch.value.map((payment) => ({
            name: PAYMENT_TRANSACTION_JOBS.EXPIRE_HOLD,
            data: { transactionId: payment.id },
            opts: { jobId: paymentTransactionJobIds.sync(payment.id) },
          })),
        );
        queued += batch.value.length;
        afterId = batch.value[batch.value.length - 1].id;
        if (batch.value.length < BATCH_SIZE) break;
      }
    } catch (cause) {
      this.logger.warn(
        `Failed to queue payment reconciliation: ${String(cause)}`,
      );
    }
    return queued;
  }
}

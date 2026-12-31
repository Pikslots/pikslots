import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject, Logger } from '@nestjs/common';
import {
  IExpirePaymentHoldUseCase,
  IHandlePaymentWebhookUseCase,
  ISyncPaymentUseCase,
} from '@pikslots/domain';
import type {
  ExpirePaymentHoldUseCase,
  HandlePaymentWebhookUseCase,
  SyncPaymentUseCase,
} from '@pikslots/domain';
import { PAYMENT_TRANSACTION_QUEUE } from '../../../shared/queue/jobs/pikslot.events';
import {
  PAYMENT_TRANSACTION_JOBS,
  type PaymentTransactionJob,
} from '../../../shared/queue/jobs';

/**
 * Runs the payment transaction jobs. Every job re-fetches from YooKassa and is safe to
 * repeat; an infrastructure failure throws so BullMQ retries it.
 */
@Processor(PAYMENT_TRANSACTION_QUEUE)
export class PaymentTransactionsProcessor extends WorkerHost {
  private readonly logger = new Logger(PaymentTransactionsProcessor.name);

  constructor(
    @Inject(IHandlePaymentWebhookUseCase)
    private readonly handleWebhook: HandlePaymentWebhookUseCase,
    @Inject(IExpirePaymentHoldUseCase)
    private readonly expireHold: ExpirePaymentHoldUseCase,
    @Inject(ISyncPaymentUseCase)
    private readonly syncPayment: SyncPaymentUseCase,
  ) {
    super();
  }

  async process(job: PaymentTransactionJob): Promise<void> {
    switch (job.name) {
      case PAYMENT_TRANSACTION_JOBS.WEBHOOK: {
        const result = await this.handleWebhook.execute(job.data);
        if (!result.ok && result.error.kind === 'infrastructure')
          throw new Error(result.error.message);
        if (!result.ok)
          this.logger.warn(
            `Webhook ${job.data.event} ${job.data.objectId}: ${result.error.message}`,
          );
        return;
      }
      case PAYMENT_TRANSACTION_JOBS.EXPIRE_HOLD:
      case PAYMENT_TRANSACTION_JOBS.SYNC: {
        const result =
          job.name === PAYMENT_TRANSACTION_JOBS.EXPIRE_HOLD
            ? await this.expireHold.execute(job.data)
            : await this.syncPayment.execute(job.data);
        if (!result.ok && result.error.kind === 'infrastructure')
          throw new Error(result.error.message);
        return;
      }
    }
  }
}

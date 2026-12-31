import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject, Logger } from '@nestjs/common';
import { IPaymentProviderRepository } from '@pikslots/domain';
import type { PaymentProviderRepository } from '@pikslots/domain';
import { PAYMENT_PROVIDER_QUEUE } from '../../../shared/queue/jobs/pikslot.events';
import {
  PAYMENT_PROVIDER_JOBS,
  type CheckTokensJobData,
  type PaymentProviderJob,
} from '../../../shared/queue/jobs';
import { PaymentOwnerNotifier } from '../services/payment.owner.notifier';

const BATCH_SIZE = 200;

/** Runs the payment provider jobs; a failure throws so BullMQ retries it. */
@Processor(PAYMENT_PROVIDER_QUEUE)
export class PaymentProvidersProcessor extends WorkerHost {
  private readonly logger = new Logger(PaymentProvidersProcessor.name);

  constructor(
    @Inject(IPaymentProviderRepository)
    private readonly providers: PaymentProviderRepository,
    private readonly notifier: PaymentOwnerNotifier,
  ) {
    super();
  }

  async process(job: PaymentProviderJob): Promise<void> {
    switch (job.name) {
      case PAYMENT_PROVIDER_JOBS.CHECK_TOKENS:
        return this.checkTokens(job.data);
      default:
        this.logger.warn(`Unknown payment provider job: ${String(job.name)}`);
    }
  }

  /**
   * Marks OAuth providers whose token ran out, and tells the owner 30 and
   * 7 days before. Each notice is recorded, so it is sent once.
   */
  private async checkTokens(data: CheckTokensJobData): Promise<void> {
    const now = new Date(data.day);
    const horizon = new Date(now.getTime() + 31 * 86_400_000);
    let afterId: string | null = null;

    for (;;) {
      const batch = await this.providers.findOAuthExpiringBefore({
        before: horizon,
        afterId,
        limit: BATCH_SIZE,
      });
      if (!batch.ok) throw new Error(batch.error.message);
      if (batch.value.length === 0) return;

      for (const provider of batch.value) {
        if (provider.isTokenExpired(now)) {
          if (provider.status === 'connected') {
            await this.providers.update(
              provider.markFailed(
                'expired',
                'The YooKassa access token expired',
                'system',
              ),
            );
            await this.notifier.notifyOwner(provider.businessId, {
              heading: 'YooKassa access has expired',
              intro:
                'Customers can’t pay online on your booking page until you connect your YooKassa shop again in Settings → Payments.',
            });
          }
          continue;
        }
        const notice = provider.dueExpiryNotice(now);
        if (notice === null) continue;
        await this.providers.update(provider.recordExpiryNotice(notice));
        const days = provider.daysUntilExpiry(now);
        await this.notifier.notifyOwner(provider.businessId, {
          heading: `YooKassa access expires in ${days} days`,
          intro: `Your YooKassa connection stops working on ${provider.credentialsExpireAt?.toISOString().slice(0, 10)}. Disconnect and connect your shop again in Settings → Payments to keep taking online payments.`,
        });
      }

      afterId = batch.value[batch.value.length - 1].id;
      if (batch.value.length < BATCH_SIZE) return;
    }
  }
}

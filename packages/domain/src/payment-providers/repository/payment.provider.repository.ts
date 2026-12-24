import type { InfrastructureError, Result } from '../../shared';
import type { PaymentProviderExistsError } from '../errors';
import type { PaymentProvider } from '../payment.provider.entity';

export interface PaymentProviderRepository {
  /** Fails with payment_provider_exists when the business already has a live provider. */
  save(
    provider: PaymentProvider,
  ): Promise<Result<void, PaymentProviderExistsError | InfrastructureError>>;
  update(provider: PaymentProvider): Promise<Result<void, InfrastructureError>>;
  /** Includes disconnected providers, so old payments can still be read. */
  findById(id: string): Promise<Result<PaymentProvider | null, InfrastructureError>>;
  /** The business's live (not disconnected) provider, if any. */
  findActiveByBusiness(
    businessId: string,
  ): Promise<Result<PaymentProvider | null, InfrastructureError>>;
  /**
   * Live OAuth providers whose token runs out before `before`, ordered by id
   * after `afterId`. For the daily token expiry scheduler.
   */
  findOAuthExpiringBefore(query: {
    before: Date;
    afterId: string | null;
    limit: number;
  }): Promise<Result<PaymentProvider[], InfrastructureError>>;
}

export const IPaymentProviderRepository = Symbol('IPaymentProviderRepository');

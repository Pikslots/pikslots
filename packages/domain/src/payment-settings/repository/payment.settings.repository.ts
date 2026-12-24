import type { InfrastructureError, Result } from '../../shared';
import type { PaymentSettings } from '../payment.settings.entity';

export interface PaymentSettingsRepository {
  /** Null when the business has never saved payment settings. */
  findByBusiness(businessId: string): Promise<Result<PaymentSettings | null, InfrastructureError>>;
  upsert(settings: PaymentSettings): Promise<Result<void, InfrastructureError>>;
}

export const IPaymentSettingsRepository = Symbol('IPaymentSettingsRepository');

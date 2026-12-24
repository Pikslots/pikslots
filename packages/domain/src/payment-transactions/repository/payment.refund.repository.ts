import type { InfrastructureError, Result } from '../../shared';
import type { PaymentRefund } from '../payment.refund.entity';

export interface PaymentRefundRepository {
  save(refund: PaymentRefund): Promise<Result<void, InfrastructureError>>;
  update(refund: PaymentRefund): Promise<Result<void, InfrastructureError>>;
  findByProviderRefundId(
    providerRefundId: string,
  ): Promise<Result<PaymentRefund | null, InfrastructureError>>;
  /** Refunds of the given payments, oldest first. */
  findByPayments(
    paymentIds: readonly string[],
  ): Promise<Result<PaymentRefund[], InfrastructureError>>;
}

export const IPaymentRefundRepository = Symbol('IPaymentRefundRepository');

import type { InfrastructureError, Result, UnauthorizedError, ValidationError } from '../../shared';
import type { BusinessNotFoundError } from '../../business/errors';
import type { PaymentSettings, UpdatePaymentSettingsInput } from '../payment.settings.entity';

// ── Get settings ──────────────────────────────────────────────────────────────

export const IGetPaymentSettingsUseCase = Symbol('IGetPaymentSettingsUseCase');

export interface GetPaymentSettingsUseCase {
  /** The business's settings, or the defaults when it has never saved any. */
  execute(command: {
    businessId: string;
  }): Promise<Result<PaymentSettings, UnauthorizedError | InfrastructureError>>;
}

// ── Update settings ───────────────────────────────────────────────────────────

export interface UpdatePaymentSettingsCommand {
  businessId: string;
  settings: Omit<UpdatePaymentSettingsInput, 'updatedBy'>;
}

export const IUpdatePaymentSettingsUseCase = Symbol('IUpdatePaymentSettingsUseCase');

export interface UpdatePaymentSettingsUseCase {
  execute(
    command: UpdatePaymentSettingsCommand,
  ): Promise<
    Result<
      PaymentSettings,
      BusinessNotFoundError | UnauthorizedError | ValidationError | InfrastructureError
    >
  >;
}

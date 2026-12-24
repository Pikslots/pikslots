import type { InfrastructureError, Result, UnauthorizedError } from '../../shared';
import type {
  PaymentOAuthError,
  PaymentProviderAuthError,
  PaymentProviderExistsError,
  PaymentProviderNotFoundError,
  PaymentProviderRejectedError,
} from '../errors';
import type { PaymentProvider } from '../payment.provider.entity';

// ── Get the connected provider ────────────────────────────────────────────────

export interface PaymentProviderSetup {
  /** The business's live provider, or null when none is connected. */
  provider: PaymentProvider | null;
  /** Whether this instance offers "Connect YooKassa" (OAuth env vars are set). */
  oauthAvailable: boolean;
  /** Where the business points its YooKassa webhooks in API-key mode. */
  webhookUrl: string | null;
}

export const IGetPaymentProviderSetupUseCase = Symbol('IGetPaymentProviderSetupUseCase');

export interface GetPaymentProviderSetupUseCase {
  execute(command: {
    businessId: string;
  }): Promise<Result<PaymentProviderSetup, UnauthorizedError | InfrastructureError>>;
}

// ── Connect with an API key ───────────────────────────────────────────────────

export interface ConnectWithApiKeyCommand {
  businessId: string;
  shopId: string;
  secretKey: string;
}

export const IConnectWithApiKeyUseCase = Symbol('IConnectWithApiKeyUseCase');

export interface ConnectWithApiKeyUseCase {
  execute(
    command: ConnectWithApiKeyCommand,
  ): Promise<
    Result<
      PaymentProvider,
      | PaymentProviderExistsError
      | PaymentProviderAuthError
      | PaymentProviderRejectedError
      | UnauthorizedError
      | InfrastructureError
    >
  >;
}

// ── Connect with partner OAuth ────────────────────────────────────────────────

export const IStartOAuthConnectUseCase = Symbol('IStartOAuthConnectUseCase');

export interface StartOAuthConnectUseCase {
  /** The provider's authorize URL to send the browser to. */
  execute(command: {
    businessId: string;
  }): Promise<
    Result<
      { authorizeUrl: string },
      PaymentOAuthError | PaymentProviderExistsError | UnauthorizedError | InfrastructureError
    >
  >;
}

export interface CompleteOAuthConnectCommand {
  code: string | null;
  state: string | null;
  /** The provider's error when the user declined, e.g. "access_denied". */
  error: string | null;
}

export const ICompleteOAuthConnectUseCase = Symbol('ICompleteOAuthConnectUseCase');

export interface CompleteOAuthConnectUseCase {
  execute(
    command: CompleteOAuthConnectCommand,
  ): Promise<
    Result<
      PaymentProvider,
      | PaymentOAuthError
      | PaymentProviderExistsError
      | PaymentProviderAuthError
      | PaymentProviderRejectedError
      | InfrastructureError
    >
  >;
}

// ── Disconnect ────────────────────────────────────────────────────────────────

export const IDisconnectPaymentProviderUseCase = Symbol('IDisconnectPaymentProviderUseCase');

export interface DisconnectPaymentProviderUseCase {
  execute(command: {
    businessId: string;
  }): Promise<Result<void, PaymentProviderNotFoundError | UnauthorizedError | InfrastructureError>>;
}

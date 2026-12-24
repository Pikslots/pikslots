import type { ErrorShape } from '../../shared';

/** The business has no usable payment provider. */
export type PaymentProviderNotFoundError = ErrorShape & {
  kind: 'payment_provider_not_found';
  businessId: string;
};

/** The business already has a provider connected; disconnect it first. */
export type PaymentProviderExistsError = ErrorShape & {
  kind: 'payment_provider_exists';
  businessId: string;
};

/** The provider refused the credentials (401/403). */
export type PaymentProviderAuthError = ErrorShape & {
  kind: 'payment_provider_auth';
};

/** The provider refused the request, e.g. a bad receipt or an amount it won't take. */
export type PaymentProviderRejectedError = ErrorShape & {
  kind: 'payment_provider_rejected';
  /** The provider's error code, e.g. "invalid_request". */
  code: string;
};

/** OAuth connect isn't set up on this instance, or the state value was wrong. */
export type PaymentOAuthError = ErrorShape & {
  kind: 'payment_oauth';
  reason: 'not_configured' | 'invalid_state' | 'exchange_failed';
};

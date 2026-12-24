import type { ErrorShape } from '../../shared';

/** Online payments are off for this business, or not set up. */
export type OnlinePaymentsUnavailableError = ErrorShape & {
  kind: 'online_payments_unavailable';
  businessId: string;
};

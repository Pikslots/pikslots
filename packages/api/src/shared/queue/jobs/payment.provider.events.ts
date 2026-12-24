import type { Job } from 'bullmq';

export const PAYMENT_PROVIDER_JOBS = {
  /** The daily OAuth token check: mark expired, send the 30- and 7-day notices. */
  CHECK_TOKENS: 'payment.provider.check.tokens',
} as const;

export interface CheckTokensJobData {
  /** ISO 8601 UTC, for the job id: one check a day across every instance. */
  day: string;
}

export type PaymentProviderJob = Job<
  CheckTokensJobData,
  void,
  typeof PAYMENT_PROVIDER_JOBS.CHECK_TOKENS
>;

/** One token check a day across every API instance. */
export const paymentProviderJobIds = {
  checkTokens: (day: string) => `payment-check-tokens-${day}`,
};

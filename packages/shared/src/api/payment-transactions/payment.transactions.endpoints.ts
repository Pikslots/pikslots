export const PAYMENT_TRANSACTION_ENDPOINTS = {
  // business (signed in): transactions and booking payments
  FIND_BY_BUSINESS: '/businesses/:id/payment-transactions',
  FIND_FOR_BOOKING: '/businesses/:id/bookings/:bookingId/payment-transaction',
  FIND_FOR_CLASS_SEAT:
    '/businesses/:id/class-sessions/:classSessionId/guests/:customerId/payment-transaction',
  CAPTURE: '/payment-transactions/:transactionId/capture',
  CANCEL: '/payment-transactions/:transactionId/cancel',
  REFUND: '/payment-transactions/:transactionId/refunds',
  // public booking page
  PUBLIC_STATUS: '/public-payment-transactions/:transactionId',
  PUBLIC_RETRY: '/public-payment-transactions/:transactionId/retry',
  // YooKassa notifications, one URL per connected provider; no session
  WEBHOOK: '/webhooks/yookassa/:providerId',
} as const;

/** What a booking's payment stands at, as shown on the booking. */
export type BookingPaymentStatus =
  | 'pending'
  | 'authorized'
  | 'paid'
  | 'partially_refunded'
  | 'refunded'
  | 'failed';

export const BOOKING_PAYMENT_STATUSES: readonly BookingPaymentStatus[] = [
  'pending',
  'authorized',
  'paid',
  'partially_refunded',
  'refunded',
  'failed',
];

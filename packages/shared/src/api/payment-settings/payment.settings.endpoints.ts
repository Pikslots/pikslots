export const PAYMENT_SETTINGS_ENDPOINTS = {
  // business (signed in): Settings → Payments → Booking page
  GET_SETTINGS: '/businesses/:id/payment-settings',
  UPDATE_SETTINGS: '/businesses/:id/payment-settings',
  // public booking page
  PUBLIC_OPTIONS: '/public-booking-page/:businessSlug/payment-options',
} as const;

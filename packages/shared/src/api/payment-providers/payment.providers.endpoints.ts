export const PAYMENT_PROVIDER_ENDPOINTS = {
  // business (signed in): Settings → Payments → Integrations
  GET_SETUP: '/businesses/:id/payment-providers',
  CONNECT_API_KEY: '/businesses/:id/payment-providers/yookassa',
  DISCONNECT: '/businesses/:id/payment-providers/yookassa',
  OAUTH_START: '/businesses/:id/payment-providers/yookassa/oauth/start',
  // the provider redirects here after the user approves; no session needed
  OAUTH_CALLBACK: '/payment-providers/yookassa/oauth/callback',
} as const;

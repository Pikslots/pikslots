/** The parts of YooKassa API objects Pikslots reads. See https://yookassa.ru/developers/api */

export interface YooKassaAmount {
  value: string;
  currency: string;
}

export interface YooKassaPayment {
  id: string;
  status: 'pending' | 'waiting_for_capture' | 'succeeded' | 'canceled';
  paid: boolean;
  amount: YooKassaAmount;
  /** The amount after YooKassa's fee; needs the "view commissions" right. */
  income_amount?: YooKassaAmount;
  refunded_amount?: YooKassaAmount;
  confirmation?: { type: string; confirmation_token?: string };
  /** For waiting_for_capture: the capture deadline. */
  expires_at?: string;
  captured_at?: string;
  metadata?: Record<string, string>;
  payment_method?: {
    type: string;
    title?: string;
    card?: { last4?: string; card_type?: string };
  };
  cancellation_details?: { party: string; reason: string };
  test: boolean;
}

export interface YooKassaRefund {
  id: string;
  payment_id: string;
  status: 'pending' | 'succeeded' | 'canceled';
  amount: YooKassaAmount;
}

export interface YooKassaMe {
  account_id: string;
  test: boolean;
}

export interface YooKassaWebhook {
  id: string;
  event: string;
  url: string;
}

export interface YooKassaError {
  type: 'error';
  id?: string;
  code: string;
  description?: string;
  parameter?: string;
}

export interface YooKassaTokenResponse {
  access_token: string;
  /** Seconds. */
  expires_in: number | string;
}

/** The body YooKassa POSTs to the webhook URL. Only `event` and `object.id` are read. */
export interface YooKassaNotification {
  type: 'notification';
  event: string;
  object: { id: string };
}

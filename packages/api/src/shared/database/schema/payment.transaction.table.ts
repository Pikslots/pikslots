import { ColumnType, Insertable, Selectable } from 'kysely';
import type {
  PaymentContact,
  PaymentKind,
  PaymentStatus,
  RefundStatus,
} from '@pikslots/domain';
import type { AuditFields } from './audit.table';

/** jsonb read as T, written as a JSON string (pg writes plain arrays as Postgres arrays). */
type JsonColumn<T> = ColumnType<T, string | undefined, string>;

/** numeric(15,2): read as a decimal string, written as one. */
type NumericColumn = ColumnType<string, string, string>;

export interface PaymentTransactionTable extends AuditFields {
  id: string; // uuid primary key, also the idempotence key of its create call
  business_id: string;
  provider_id: string; // fk → payment_providers.id
  target_kind: 'booking' | 'class_seat';
  booking_id: string | null; // bookings.id, no fk: kept after the booking is deleted
  class_session_id: string | null;
  customer_id: string | null;
  booking_ref: string;
  contact: JsonColumn<PaymentContact>; // as typed on the booking page
  provider_name: 'yookassa';
  provider_payment_id: string | null; // unique
  idempotence_key: string;
  amount: NumericColumn;
  currency: 'RUB';
  kind: PaymentKind;
  capture: boolean;
  holds_slot: boolean;
  status: PaymentStatus;
  cancellation_reason: string | null;
  payment_method: string | null;
  payment_method_title: string | null;
  commission: ColumnType<string | null, string | null, string | null>;
  test_mode: boolean;
  hold_expires_at: Date;
  capture_expires_at: Date | null;
  paid_at: Date | null;
  refunded_amount: NumericColumn;
}

export interface PaymentRefundTable {
  id: string;
  transaction_id: string; // fk → payment_transactions.id
  business_id: string;
  provider_refund_id: string | null; // unique
  idempotence_key: string;
  amount: NumericColumn;
  currency: 'RUB';
  status: RefundStatus;
  reason: string;
  created_at: Date;
  created_by: string;
  updated_at: Date;
  updated_by: string;
}

export type PaymentTransactionTableSelect = Selectable<PaymentTransactionTable>;
export type PaymentTransactionTableInsert = Insertable<PaymentTransactionTable>;
export type PaymentRefundTableSelect = Selectable<PaymentRefundTable>;
export type PaymentRefundTableInsert = Insertable<PaymentRefundTable>;

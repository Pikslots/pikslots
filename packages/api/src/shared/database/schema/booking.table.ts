import { Selectable, Insertable, Updateable, ColumnType } from 'kysely';
import type { AuditFields } from './audit.table';
import type {
  BookingCancelledBy,
  BookingPaymentStatus,
  BookingStatus,
  CustomFieldAnswer,
  ServiceSnapshot,
} from '@pikslots/domain';

export interface BookingTable extends AuditFields {
  id: string; // uuid primary key
  booking_id: string; // human-readable reference e.g. "BK-0001"
  booking_start_time: Date; // UTC timestamptz
  booking_end_time: Date; // UTC timestamptz
  business_id: string; // fk → businesses.id
  service_id: string; // fk → services.id
  customer_id: string; // fk → customers.id
  user_id: string | null; // fk → users.id (null = unassigned public booking)
  service_snapshot: ServiceSnapshot; // jsonb — frozen copy at booking time
  status: ColumnType<BookingStatus, BookingStatus | undefined, BookingStatus>; // defaults to 'pending'. A cancelled or no_show booking no longer holds its time
  label: ColumnType<string | null, never, never>; // the free text `status` replaced. No longer read or written; kept until a later migration drops it
  cancelled_at: Date | null; // when the status became cancelled; null while it isn't
  cancelled_by: BookingCancelledBy | null; // who cancelled it; null while it isn't cancelled, and on bookings cancelled before this was recorded
  cancelled_by_user_id: string | null; // the team member who cancelled it; null when the customer did. No fk: it is a record of what happened, like the audit columns
  notes: string | null; // optional notes for the booking
  // jsonb, defaults to [] — the customer's answers to the custom fields, with a copy of each field
  custom_field_answers: ColumnType<
    CustomFieldAnswer[],
    string | undefined,
    string
  >;
  terms_accepted_at: Date | null; // when the customer accepted the business's terms while booking online; null when not required or staff created it
  // when the customer was emailed a review link; null until then. Only the
  // reviews module reads or writes it, so the booking mapper leaves it out.
  review_requested_at: Date | null;
  // the start time the booking's reminders were sent for, one column per kind
  // of reminder; null until then. Only the reminder task writes them, so the
  // booking mapper leaves them out.
  reminded_for: Date | null; // the in-app reminder to the assigned team member
  customer_reminded_for: Date | null; // the customer's reminder
  team_reminded_for: Date | null; // the team reminder to the assigned team member
  // where the booking's online payment stands; null when it has none. Only the
  // payments module writes it, so the booking mapper reads it but never writes it.
  payment_status: ColumnType<
    BookingPaymentStatus | null,
    BookingPaymentStatus | null | undefined,
    BookingPaymentStatus | null
  >;
}

export type BookingTableSelect = Selectable<BookingTable>;
export type BookingTableInsert = Insertable<BookingTable>;
export type BookingTableUpdate = Updateable<BookingTable>;

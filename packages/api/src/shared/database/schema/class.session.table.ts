import { Selectable, Insertable, Updateable, ColumnType } from 'kysely';
import type { BookingPaymentStatus, CustomFieldAnswer } from '@pikslots/domain';
import type { AuditFields } from './audit.table';

export interface ClassSessionTable extends AuditFields {
  id: string; // uuid primary key
  session_ref: string; // human-readable reference, unique per business
  business_id: string; // fk → businesses.id
  class_id: string | null; // fk → classes.id (null once the class is deleted)
  user_id: string; // fk → users.id (provider)
  title: string; // copied from the class
  color_code: string; // copied from the class
  cost: number; // per session
  duration_in_mins: number; // per session
  seats: number; // per session
  start_time: Date; // UTC timestamptz
  end_time: Date; // UTC timestamptz
  label: string | null;
  notes: string | null;
  video_link: string | null;
}

export type ClassSessionTableSelect = Selectable<ClassSessionTable>;
export type ClassSessionTableInsert = Insertable<ClassSessionTable>;
export type ClassSessionTableUpdate = Updateable<ClassSessionTable>;

export interface ClassSessionGuestTable {
  class_session_id: string; // fk → class_sessions.id
  customer_id: string; // fk → customers.id
  business_id: string; // fk → businesses.id
  booking_ref: string; // the guest's own booking reference, unique per business
  // jsonb, defaults to [] — the guest's answers to the custom fields, with a copy of each field
  custom_field_answers: ColumnType<
    CustomFieldAnswer[],
    string | undefined,
    string
  >;
  terms_accepted_at: Date | null; // when the guest accepted the business's terms while booking online; null otherwise
  created_at: Date;
  created_by: string;
  // where the seat's online payment stands; null when it has none
  payment_status: ColumnType<
    BookingPaymentStatus | null,
    BookingPaymentStatus | null | undefined,
    BookingPaymentStatus | null
  >;
}

export type ClassSessionGuestTableSelect = Selectable<ClassSessionGuestTable>;
export type ClassSessionGuestTableInsert = Insertable<ClassSessionGuestTable>;

import { ColumnType, Selectable, Insertable, Updateable } from 'kysely';
import type { AuditFields } from './audit.table';

export interface ClassTable extends AuditFields {
  id: string; // uuid primary key
  title: string; // unique per business
  description: string;
  images: ColumnType<string[], string, string>; // jsonb list of up to 5 image keys, written as a JSON string
  duration_in_mins: number;
  seats: number;
  cost: number;
  is_hidden_from_booking_page: boolean;
  color_code: string; // calendar colour for the class and its sessions
  business_id: string; // fk → businesses.id
}

export type ClassTableSelect = Selectable<ClassTable>;
export type ClassTableInsert = Insertable<ClassTable>;
export type ClassTableUpdate = Updateable<ClassTable>;

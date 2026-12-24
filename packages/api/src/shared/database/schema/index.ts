import type { AuditFields } from './audit.table';
import { UserTable } from './user.table';
import { BusinessTable } from './business.table';
import { ServiceTable } from './service.table';
import { ServiceGroupTable } from './service.group.table';
import { ServiceGroupAssignmentTable } from './service.group.assignment.table';
import { ServiceUserAssignmentTable } from './service.user.assignment.table';
import { ClassTable } from './class.table';
import { ClassGroupTable } from './class.group.table';
import { ClassGroupAssignmentTable } from './class.group.assignment.table';
import { CustomerTable } from './customer.table';
import { CustomerImportTable } from './customer.import.table';
import { TimeOffTable } from './timeoff.table';
import { BookingTable } from './booking.table';
import { BreakTable } from './break.table';
import { AuditLogTable } from './audit.log.table';
import { SessionTable } from './session.table';
import { NotificationTable } from './notification.table';
import { ReviewTable } from './review.table';
import { PaymentProviderTable } from './payment.provider.table';
import { PaymentSettingsTable } from './payment.settings.table';
import {
  PaymentRefundTable,
  PaymentTransactionTable,
} from './payment.transaction.table';
import {
  ClassSessionGuestTable,
  ClassSessionTable,
} from './class.session.table';

export type { AuditFields };

export interface PikSlotsDatabase {
  users: UserTable;
  businesses: BusinessTable;
  services: ServiceTable;
  service_groups: ServiceGroupTable;
  service_group_assignments: ServiceGroupAssignmentTable;
  service_user_assignments: ServiceUserAssignmentTable;
  classes: ClassTable;
  class_groups: ClassGroupTable;
  class_group_assignments: ClassGroupAssignmentTable;
  customers: CustomerTable;
  customer_imports: CustomerImportTable;
  timeoffs: TimeOffTable;
  bookings: BookingTable;
  breaks: BreakTable;
  audit_logs: AuditLogTable;
  sessions: SessionTable;
  notifications: NotificationTable;
  class_sessions: ClassSessionTable;
  class_session_guests: ClassSessionGuestTable;
  reviews: ReviewTable;
  payment_providers: PaymentProviderTable;
  payment_settings: PaymentSettingsTable;
  payment_transactions: PaymentTransactionTable;
  payment_refunds: PaymentRefundTable;
}

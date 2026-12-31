import { Booking } from '@pikslots/domain';
import {
  domainAuditToPersistence,
  persistenceAuditToDomain,
} from '../../../shared/database/mapper/audit.fields.mapper';
import {
  BookingTableInsert,
  BookingTableSelect,
} from '../../../shared/database/schema/booking.table';

export class BookingPersistenceMapper {
  public persistenceToDomain(row: BookingTableSelect): Booking {
    return Booking.reconstitute({
      id: row.id,
      bookingId: row.booking_id,
      bookingStartTime: row.booking_start_time.toISOString(),
      bookingEndTime: row.booking_end_time.toISOString(),
      businessId: row.business_id,
      serviceId: row.service_id,
      customerId: row.customer_id,
      userId: row.user_id,
      serviceSnapshot: row.service_snapshot,
      status: row.status,
      notes: row.notes ?? null,
      customFieldAnswers: row.custom_field_answers ?? [],
      termsAcceptedAt: row.terms_accepted_at ?? null,
      // written only by the payments module, so domainToPersistence leaves it out
      paymentStatus: row.payment_status ?? null,
      cancelledAt: row.cancelled_at ?? null,
      cancelledBy: row.cancelled_by ?? null,
      cancelledByUserId: row.cancelled_by_user_id ?? null,
      ...persistenceAuditToDomain(row),
    });
  }

  public domainToPersistence(booking: Booking): BookingTableInsert {
    return {
      id: booking.id,
      booking_id: booking.bookingId,
      booking_start_time: new Date(booking.bookingStartTime),
      booking_end_time: new Date(booking.bookingEndTime),
      business_id: booking.businessId,
      service_id: booking.serviceId,
      customer_id: booking.customerId,
      user_id: booking.userId,
      service_snapshot: booking.serviceSnapshot,
      status: booking.status,
      notes: booking.notes,
      // A string, because `pg` would write a plain array as a Postgres array, not JSON.
      custom_field_answers: JSON.stringify(booking.customFieldAnswers),
      terms_accepted_at: booking.termsAcceptedAt,
      cancelled_at: booking.cancelledAt,
      cancelled_by: booking.cancelledBy,
      cancelled_by_user_id: booking.cancelledByUserId,
      ...domainAuditToPersistence(booking),
    };
  }
}

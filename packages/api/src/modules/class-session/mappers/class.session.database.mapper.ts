import { Booking, ClassSession } from '@pikslots/domain';
import type { CustomFieldAnswer } from '@pikslots/domain';
import { randomUUID } from 'crypto';
import {
  domainAuditToPersistence,
  persistenceAuditToDomain,
} from '../../../shared/database/mapper/audit.fields.mapper';
import type {
  ClassSessionGuestTableInsert,
  ClassSessionTableInsert,
  ClassSessionTableSelect,
} from '../../../shared/database/schema/class.session.table';

export class ClassSessionPersistenceMapper {
  public persistenceToDomain(
    row: ClassSessionTableSelect,
    guestCustomerIds: string[],
  ): ClassSession {
    return ClassSession.reconstitute({
      id: row.id,
      sessionRef: row.session_ref,
      businessId: row.business_id,
      classId: row.class_id,
      userId: row.user_id,
      title: row.title,
      colorCode: row.color_code,
      cost: row.cost,
      durationInMins: row.duration_in_mins,
      seats: row.seats,
      startTime: row.start_time.toISOString(),
      endTime: row.end_time.toISOString(),
      label: row.label ?? null,
      notes: row.notes ?? null,
      videoLink: row.video_link ?? null,
      guestCustomerIds,
      ...persistenceAuditToDomain(row),
    });
  }

  public domainToPersistence(session: ClassSession): ClassSessionTableInsert {
    return {
      id: session.id,
      session_ref: session.sessionRef,
      business_id: session.businessId,
      class_id: session.classId,
      user_id: session.userId,
      title: session.title,
      color_code: session.colorCode,
      cost: session.cost,
      duration_in_mins: session.durationInMins,
      seats: session.seats,
      start_time: new Date(session.startTime),
      end_time: new Date(session.endTime),
      label: session.label,
      notes: session.notes,
      video_link: session.videoLink,
      ...domainAuditToPersistence(session),
    };
  }

  public guestsToPersistence(
    session: ClassSession,
    addedBy: string,
  ): ClassSessionGuestTableInsert[] {
    const addedAt = new Date();
    return session.guestCustomerIds.map((customerId) =>
      ClassSessionPersistenceMapper.guestRow(
        session.id,
        session.businessId,
        customerId,
        addedBy,
        addedAt,
      ),
    );
  }

  /**
   * One guest row with a fresh booking reference of its own. Guests added by
   * staff have no custom field answers.
   */
  public static guestRow(
    sessionId: string,
    businessId: string,
    customerId: string,
    addedBy: string,
    addedAt: Date = new Date(),
    customFieldAnswers: CustomFieldAnswer[] = [],
    termsAcceptedAt: Date | null = null,
  ): ClassSessionGuestTableInsert {
    return {
      class_session_id: sessionId,
      customer_id: customerId,
      business_id: businessId,
      booking_ref: Booking.createUniqueBookingId(randomUUID()),
      // A string, because `pg` would write a plain array as a Postgres array, not JSON.
      custom_field_answers: JSON.stringify(customFieldAnswers),
      terms_accepted_at: termsAcceptedAt,
      created_at: addedAt,
      created_by: addedBy,
    };
  }
}

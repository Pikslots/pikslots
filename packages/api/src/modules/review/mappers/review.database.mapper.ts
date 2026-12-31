import { Review } from '@pikslots/domain';
import {
  domainAuditToPersistence,
  persistenceAuditToDomain,
} from '../../../shared/database/mapper/audit.fields.mapper';
import type {
  ReviewTableInsert,
  ReviewTableSelect,
} from '../../../shared/database/schema/review.table';

export class ReviewPersistenceMapper {
  public persistenceToDomain(row: ReviewTableSelect): Review {
    return Review.reconstitute({
      id: row.id,
      businessId: row.business_id,
      bookingId: row.booking_id,
      customerId: row.customer_id,
      customerName: row.customer_name,
      serviceTitle: row.service_title,
      bookingStartTime: row.booking_start_time.toISOString(),
      rating: row.rating,
      comment: row.comment,
      status: row.status,
      publishedAt: row.published_at,
      reply: row.reply,
      repliedAt: row.replied_at,
      repliedBy: row.replied_by,
      ...persistenceAuditToDomain(row),
    });
  }

  public domainToPersistence(review: Review): ReviewTableInsert {
    return {
      id: review.id,
      business_id: review.businessId,
      booking_id: review.bookingId,
      customer_id: review.customerId,
      customer_name: review.customerName,
      service_title: review.serviceTitle,
      booking_start_time: new Date(review.bookingStartTime),
      rating: review.rating,
      comment: review.comment,
      status: review.status,
      published_at: review.publishedAt,
      reply: review.replyText,
      replied_at: review.repliedAt,
      replied_by: review.repliedBy,
      ...domainAuditToPersistence(review),
    };
  }
}

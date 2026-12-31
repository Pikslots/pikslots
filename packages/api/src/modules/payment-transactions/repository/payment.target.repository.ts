import { Inject, Injectable } from '@nestjs/common';
import { err, ok } from '@pikslots/domain';
import type {
  BookingPaymentStatus,
  InfrastructureError,
  PaymentTarget,
  Result,
} from '@pikslots/domain';
import { Kysely } from 'kysely';
import { PIKSLOTS_DB } from '../../../shared/database/pikslots.database.module';
import { PikSlotsDatabase } from '../../../shared/database/schema';
import { infrastructure } from '../../../shared/database/repository.helpers';

/**
 * What the payments module changes on the booking or class seat a payment is
 * for: its payment status, and releasing it when a required payment fails.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class PaymentTargetRepository {
  constructor(
    @Inject(PIKSLOTS_DB) private readonly db: Kysely<PikSlotsDatabase>,
  ) {}

  async setPaymentStatus(
    target: PaymentTarget,
    status: BookingPaymentStatus | null,
  ): Promise<Result<void, InfrastructureError>> {
    try {
      if (target.kind === 'booking')
        await this.db
          .updateTable('bookings')
          .set({ payment_status: status })
          .where('id', '=', target.bookingId)
          .execute();
      else
        await this.db
          .updateTable('class_session_guests')
          .set({ payment_status: status })
          .where('class_session_id', '=', target.classSessionId)
          .where('customer_id', '=', target.customerId)
          .execute();
      return ok(undefined);
    } catch (cause) {
      return err(infrastructure('Failed to set the payment status', cause));
    }
  }

  /**
   * Frees the slot or seat of a booking whose required payment didn't go
   * through. A booking is soft-deleted, so it no longer blocks free slots but
   * can still be looked up; a class seat is removed. Only touches a target
   * that is still waiting for its payment, so a paid booking is never freed.
   * Returns whether anything was released.
   */
  async release(
    target: PaymentTarget,
    releasedBy: string,
  ): Promise<Result<boolean, InfrastructureError>> {
    try {
      if (target.kind === 'booking') {
        // the booking's actor columns are user/customer uuids: a release by
        // the system (an expired hold) leaves them as they were
        const actor = UUID.test(releasedBy) ? releasedBy : null;
        const result = await this.db
          .updateTable('bookings')
          .set({
            payment_status: 'failed',
            is_deleted: true,
            deleted_at: new Date(),
            deleted_by: actor,
            updated_at: new Date(),
            ...(actor ? { updated_by: actor } : {}),
          })
          .where('id', '=', target.bookingId)
          .where('is_deleted', '=', false)
          .where('payment_status', '=', 'pending')
          .executeTakeFirst();
        return ok(Number(result.numUpdatedRows ?? 0) > 0);
      }
      const result = await this.db
        .deleteFrom('class_session_guests')
        .where('class_session_id', '=', target.classSessionId)
        .where('customer_id', '=', target.customerId)
        .where('payment_status', '=', 'pending')
        .executeTakeFirst();
      return ok(Number(result.numDeletedRows ?? 0) > 0);
    } catch (cause) {
      return err(infrastructure('Failed to release the booking', cause));
    }
  }

  /** The service or class title, for the payment description and receipt. */
  async title(
    target: PaymentTarget,
  ): Promise<Result<string | null, InfrastructureError>> {
    try {
      if (target.kind === 'booking') {
        const row = await this.db
          .selectFrom('bookings')
          .select('service_snapshot')
          .where('id', '=', target.bookingId)
          .executeTakeFirst();
        return ok(row?.service_snapshot.title ?? null);
      }
      const row = await this.db
        .selectFrom('class_sessions')
        .select('title')
        .where('id', '=', target.classSessionId)
        .executeTakeFirst();
      return ok(row?.title ?? null);
    } catch (cause) {
      return err(infrastructure('Failed to find the booking', cause));
    }
  }

  /** Whether the booking or seat still exists (it may have been deleted from the dashboard). */
  async exists(
    target: PaymentTarget,
  ): Promise<Result<boolean, InfrastructureError>> {
    try {
      const row =
        target.kind === 'booking'
          ? await this.db
              .selectFrom('bookings')
              .select('id')
              .where('id', '=', target.bookingId)
              .where('is_deleted', '=', false)
              .executeTakeFirst()
          : await this.db
              .selectFrom('class_session_guests')
              .select('customer_id')
              .where('class_session_id', '=', target.classSessionId)
              .where('customer_id', '=', target.customerId)
              .executeTakeFirst();
      return ok(row !== undefined);
    } catch (cause) {
      return err(infrastructure('Failed to find the booking', cause));
    }
  }
}

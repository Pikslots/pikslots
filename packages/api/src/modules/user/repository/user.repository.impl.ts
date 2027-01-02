import { Inject, Injectable } from '@nestjs/common';
import {
  CANCELLED_CLASS_SESSION_LABEL,
  err,
  ok,
  InfrastructureError,
  Result,
  Slot,
  User,
  UserAlreadyExistsError,
  UserBreak,
  UserTimeoff,
  UserNotFoundError,
  UserRepository,
  UserRole,
  WeekDay,
  BookingTimePolicies,
  SLOT_FREEING_BOOKING_STATUSES,
} from '@pikslots/domain';
import { Kysely } from 'kysely';
import { PIKSLOTS_DB } from '../../../shared/database/pikslots.database.module';
import {
  isUniqueViolation,
  getUniqueViolationField,
} from '../../../shared/database/helpers';
import { PikSlotsDatabase } from '../../../shared/database/schema';
import { UserPersistenceMapper } from '../mappers/user.database.mapper';

@Injectable()
export class UserRepositoryImpl implements UserRepository {
  private readonly mapper = new UserPersistenceMapper();

  constructor(
    @Inject(PIKSLOTS_DB) private readonly db: Kysely<PikSlotsDatabase>,
  ) {}

  async save(
    user: User,
  ): Promise<Result<void, UserAlreadyExistsError | InfrastructureError>> {
    try {
      await this.db
        .insertInto('users')
        .values(this.mapper.domainToPersistence(user))
        .execute();
      return ok(undefined);
    } catch (cause) {
      if (isUniqueViolation(cause)) {
        const field = getUniqueViolationField(cause);
        return err<UserAlreadyExistsError>({
          kind: 'user_already_exists',
          message: `A user with this ${field} already exists`,
          timestamp: new Date(),
          field,
        });
      }

      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to save user',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async findById(
    id: string,
  ): Promise<Result<User | null, UserNotFoundError | InfrastructureError>> {
    try {
      const row = await this.db
        .selectFrom('users')
        .selectAll()
        .where('id', '=', id)
        .where('is_deleted', '=', false)
        .executeTakeFirst();

      if (!row) return ok(null);

      return ok(this.mapper.persistenceToDomain(row));
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to find user by id',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async findByEmail(
    email: string,
  ): Promise<Result<User | null, UserNotFoundError | InfrastructureError>> {
    try {
      const row = await this.db
        .selectFrom('users')
        .selectAll()
        .where('email', '=', email)
        .where('is_deleted', '=', false)
        .executeTakeFirst();

      if (!row) return ok(null);

      return ok(this.mapper.persistenceToDomain(row));
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to find user by email',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async findAllByBusiness(
    businessId: string,
  ): Promise<Result<User[], InfrastructureError>> {
    try {
      const rows = await this.db
        .selectFrom('users')
        .selectAll()
        .where('business_id', '=', businessId)
        .where('is_deleted', '=', false)
        .execute();
      return ok(rows.map((row) => this.mapper.persistenceToDomain(row)));
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to find users by business',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async findAllByIds(
    ids: string[],
  ): Promise<Result<User[], InfrastructureError>> {
    if (ids.length === 0) return ok([]);
    try {
      const rows = await this.db
        .selectFrom('users')
        .selectAll()
        .where('id', 'in', ids)
        .execute();
      return ok(rows.map((row) => this.mapper.persistenceToDomain(row)));
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to find users by ids',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async findAllByRole(
    role: UserRole,
    businessId?: string,
  ): Promise<Result<User[], InfrastructureError>> {
    try {
      const rows = await this.db
        .selectFrom('users')
        .selectAll()
        .where('role', '=', role)
        .where('is_deleted', '=', false)
        .$if(businessId !== undefined, (qb) =>
          qb.where('business_id', '=', businessId as string),
        )
        .execute();
      return ok(rows.map((row) => this.mapper.persistenceToDomain(row)));
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to find users by role',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async update(
    user: User,
  ): Promise<Result<void, UserNotFoundError | InfrastructureError>> {
    try {
      const result = await this.db
        .updateTable('users')
        .set(this.mapper.domainToPersistence(user))
        .where('id', '=', user.id)
        .where('is_deleted', '=', false)
        .executeTakeFirst();

      if (!result.numUpdatedRows || result.numUpdatedRows === BigInt(0)) {
        return err<UserNotFoundError>({
          kind: 'user_not_found',
          by: 'id',
          value: user.id,
          message: `User not found against ${user.id}`,
          timestamp: new Date(),
        });
      }

      return ok(undefined);
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to update user',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async updateProfile(
    user: User,
  ): Promise<
    Result<
      void,
      UserNotFoundError | UserAlreadyExistsError | InfrastructureError
    >
  > {
    const result = await this.update(user);
    if (result.ok || result.error.kind !== 'infrastructure') return result;
    if (!isUniqueViolation(result.error.cause)) return result;

    const field = getUniqueViolationField(result.error.cause);
    return err<UserAlreadyExistsError>({
      kind: 'user_already_exists',
      message: `A user with this ${field} already exists`,
      timestamp: new Date(),
      field,
    });
  }

  async existsByEmail(
    email: string,
  ): Promise<Result<boolean, InfrastructureError>> {
    try {
      const row = await this.db
        .selectFrom('users')
        .select('id')
        .where('email', '=', email)
        .where('is_deleted', '=', false)
        .executeTakeFirst();

      return ok(row !== undefined);
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to check user existence by email',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async existsByUsername(
    username: string,
  ): Promise<Result<boolean, InfrastructureError>> {
    try {
      const row = await this.db
        .selectFrom('users')
        .select('id')
        .where('username', '=', username)
        .where('is_deleted', '=', false)
        .executeTakeFirst();

      return ok(row !== undefined);
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to check user existence by username',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async findBookedSlotsForUser(
    userId: string,
    businessId: string,
    startDateTime: string,
    endDateTime: string,
  ): Promise<Result<Slot[], InfrastructureError>> {
    try {
      const rows = await this.db
        .selectFrom('bookings')
        .select(['booking_start_time', 'booking_end_time'])
        .where('user_id', '=', userId)
        .where('business_id', '=', businessId)
        .where('booking_start_time', '<', new Date(endDateTime))
        .where('booking_end_time', '>', new Date(startDateTime))
        .where('is_deleted', '=', false)
        .where('status', 'not in', [...SLOT_FREEING_BOOKING_STATUSES]) // a cancelled or no-show booking's time is free again
        .execute();

      return ok(
        rows.map((row) => ({
          startTime: row.booking_start_time.toISOString(),
          endTime: row.booking_end_time.toISOString(),
        })),
      );
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to find booked slots for user',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async findClassSessionSlotsForUser(
    userId: string,
    businessId: string,
    startDateTime: string,
    endDateTime: string,
  ): Promise<Result<Slot[], InfrastructureError>> {
    try {
      const rows = await this.db
        .selectFrom('class_sessions')
        .select(['start_time', 'end_time'])
        .where('user_id', '=', userId)
        .where('business_id', '=', businessId)
        .where('start_time', '<', new Date(endDateTime))
        .where('end_time', '>', new Date(startDateTime))
        .where('is_deleted', '=', false)
        .where('label', 'is distinct from', CANCELLED_CLASS_SESSION_LABEL)
        .execute();

      return ok(
        rows.map((row) => ({
          startTime: row.start_time.toISOString(),
          endTime: row.end_time.toISOString(),
        })),
      );
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to find class sessions for user',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async findBookingTimePolicies(
    businessId: string,
  ): Promise<Result<BookingTimePolicies, InfrastructureError>> {
    try {
      const row = await this.db
        .selectFrom('businesses')
        .select(['booking_policies'])
        .where('id', '=', businessId)
        .where('is_deleted', '=', false)
        .executeTakeFirstOrThrow();

      const { leadTime, scheduleWindow } = row.booking_policies;
      return ok({
        leadTime: { unit: leadTime.unit, value: leadTime.value },
        scheduleWindow: {
          unit: scheduleWindow.unit,
          value: scheduleWindow.value,
        },
      });
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to find available dates for booking',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async findUserBreaks(
    userId: string,
    businessId: string,
    day?: WeekDay,
  ): Promise<Result<UserBreak[], InfrastructureError>> {
    try {
      const rows = await this.db
        .selectFrom('breaks')
        .select(['day', 'start_time', 'end_time'])
        .where('user_id', '=', userId)
        .where('business_id', '=', businessId)
        .$if(day !== undefined, (qb) => qb.where('day', '=', day!))
        .where('is_deleted', '=', false)
        .execute();

      return ok(
        rows.map((row) => ({
          day: row.day,
          startTime: row.start_time,
          endTime: row.end_time,
        })),
      );
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to find user breaks',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async findUserTimeoffsForRange(
    userId: string,
    businessId: string,
    rangeStart: string,
    rangeEnd: string,
  ): Promise<Result<UserTimeoff[], InfrastructureError>> {
    try {
      // an all-day time off stores the start of its last day as its end
      const earliestEnd = new Date(rangeStart);
      earliestEnd.setUTCDate(earliestEnd.getUTCDate() - 2);

      const rows = await this.db
        .selectFrom('timeoffs')
        .select([
          'title',
          'start_date_time',
          'end_date_time',
          'all_day',
          'time_zone',
          'recurrence',
        ])
        .where('user_id', '=', userId)
        .where('business_id', '=', businessId)
        .where('start_date_time', '<', new Date(rangeEnd))
        .where((eb) =>
          eb.or([
            eb('recurrence', 'is not', null),
            eb('end_date_time', '>', earliestEnd),
          ]),
        )
        .where('is_deleted', '=', false)
        .execute();

      return ok(
        rows.map((row) => ({
          title: row.title,
          startDateTime: row.start_date_time.toISOString(),
          endDateTime: row.end_date_time.toISOString(),
          allDay: row.all_day,
          timeZone: row.time_zone,
          recurrence: row.recurrence,
        })),
      );
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to find user timeoffs for range',
        timestamp: new Date(),
        cause,
      });
    }
  }
}

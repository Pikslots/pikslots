import { Inject, Injectable } from '@nestjs/common';
import { err, IUserRepository, ok } from '@pikslots/domain';
import type {
  InfrastructureError,
  Result,
  Slot,
  UserInactiveError,
  UserNotFoundError,
  UserRepository,
  UserSuspendedError,
  WeekDay,
} from '@pikslots/domain';
import {
  findFreeSlots,
  formatIsoInTimezone,
  getWeekDay,
  isoToMillis,
  toBlockedTimes,
  workingWindow,
} from '@pikslots/datetime';
import { expandTimeoff } from '../../timeoff/helpers/expand.timeoff';

export interface TeamMemberSlotsQuery {
  userId: string;
  businessId: string;
  date: string; // 'YYYY-MM-DD' in `timeZone`
  timeZone: string; // the business's, which working hours and breaks are in
  durationInMins: number;
  bufferTimeInMins: number;
  earliestStartMs: number; // no slot starts before this
  ignore?: Slot; // a booking that is being moved: its current time doesn't block
}

export type TeamMemberSlotsError =
  | UserNotFoundError
  | UserSuspendedError
  | UserInactiveError
  | InfrastructureError;

const USER_SUSPENDED_ERR: UserSuspendedError = {
  kind: 'user_suspended',
  reason: 'selected users has been suspended',
  message: 'selected users has been suspended',
  timestamp: new Date(),
};

const USER_INACTIVE_ERR: UserInactiveError = {
  kind: 'user_inactive',
  status: 'inactive',
  message: 'selected user is inactive',
  timestamp: new Date(),
};

/**
 * The times a team member can be booked at. The booking page shows these, and
 * the public endpoints take a booking only at one of them, so both read them
 * from here.
 */
@Injectable()
export class TeamMemberSlotsService {
  constructor(
    @Inject(IUserRepository) private readonly userRepository: UserRepository,
  ) {}

  /** The free slots of one day, from the team member's working hours, breaks, time off, bookings and classes. */
  async findFreeSlots(
    query: TeamMemberSlotsQuery,
  ): Promise<Result<Slot[], TeamMemberSlotsError>> {
    const { userId, businessId, date, timeZone, bufferTimeInMins } = query;

    const userResult = await this.userRepository.findById(userId);
    if (!userResult.ok) return err(userResult.error);

    // Free slots need no sign-in, so a user is only answered for inside their own business.
    const user = userResult.value;
    if (!user || user.businessId !== businessId) {
      return err<UserNotFoundError>({
        kind: 'user_not_found',
        message: `User not found by id: ${userId}`,
        by: 'id',
        value: userId,
        timestamp: new Date(),
      });
    }
    if (user.status === 'inactive') return err(USER_INACTIVE_ERR);
    if (user.status === 'suspended') return err(USER_SUSPENDED_ERR);

    const weekDay = getWeekDay(date) as WeekDay;
    const dayHours = user.userWorkingHours[weekDay];
    if (!dayHours.enabled) return ok([]); // a day off

    // The working hours in UTC. `lookupEnd` is one buffer past closing, because
    // whatever starts within it still blocks the last slot of the day.
    const window = workingWindow(date, dayHours, timeZone, bufferTimeInMins);

    const booked = await this.userRepository.findBookedSlotsForUser(
      userId,
      businessId,
      window.start,
      window.lookupEnd,
    );
    if (!booked.ok) return err(booked.error);

    const classSessions =
      await this.userRepository.findClassSessionSlotsForUser(
        userId,
        businessId,
        window.start,
        window.lookupEnd,
      );
    if (!classSessions.ok) return err(classSessions.error);

    const breaks = await this.userRepository.findUserBreaks(
      userId,
      businessId,
      weekDay,
    );
    if (!breaks.ok) return err(breaks.error);

    const timeoffs = await this.userRepository.findUserTimeoffsForRange(
      userId,
      businessId,
      window.start,
      window.lookupEnd,
    );
    if (!timeoffs.ok) return err(timeoffs.error);

    const { ignore } = query;
    const bookings = ignore
      ? booked.value.filter(
          (slot) =>
            isoToMillis(slot.startTime) !== isoToMillis(ignore.startTime) ||
            isoToMillis(slot.endTime) !== isoToMillis(ignore.endTime),
        )
      : booked.value;

    return ok(
      findFreeSlots({
        date,
        timezone: timeZone,
        dayHours,
        durationInMins: query.durationInMins,
        bufferTimeInMins,
        earliestStartMs: query.earliestStartMs,
        blocked: toBlockedTimes([
          ...bookings,
          ...classSessions.value,
          ...timeoffs.value.flatMap((timeoff) =>
            expandTimeoff(timeoff, window.start, window.lookupEnd),
          ),
        ]),
        breaks: breaks.value,
      }),
    );
  }

  /**
   * Whether `startTime` is a slot the booking page would offer for this
   * duration and buffer. False for a team member who can't be booked.
   * The lead time and scheduling window are the caller's to check.
   */
  async isFreeSlot(
    query: Omit<TeamMemberSlotsQuery, 'date' | 'earliestStartMs'> & {
      startTime: string; // ISO 8601 UTC
    },
  ): Promise<Result<boolean, InfrastructureError>> {
    const { startTime, ...rest } = query;
    const slots = await this.findFreeSlots({
      ...rest,
      date: formatIsoInTimezone(startTime, query.timeZone, 'yyyy-MM-dd'),
      earliestStartMs: 0,
    });
    if (!slots.ok)
      return slots.error.kind === 'infrastructure'
        ? err(slots.error)
        : ok(false);

    const startMs = isoToMillis(startTime);
    return ok(
      slots.value.some((slot) => isoToMillis(slot.startTime) === startMs),
    );
  }
}

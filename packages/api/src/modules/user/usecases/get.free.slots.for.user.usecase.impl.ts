import { Inject, Injectable } from '@nestjs/common';
import {
  err,
  InfrastructureError,
  IUserRepository,
  ok,
  Result,
  Slot,
  UserNotFoundError,
  WeekDay,
} from '@pikslots/domain';
import type {
  GetFreeSlotsForUser,
  GetFreeSlotsForUserCommand,
  UserInactiveError,
  UserRepository,
  UserSuspendedError,
} from '@pikslots/domain';
import {
  bookingWindowRange,
  findFreeSlots,
  getWeekDay,
  isoToMillis,
  millisToIso,
  toBlockedTimes,
  workingHourToUTC,
  workingWindow,
} from '@pikslots/datetime';
import { expandTimeoff } from 'src/modules/timeoff/helpers/expand.timeoff';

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

@Injectable()
export class GetFreeSlotsForUserUseCaseImpl implements GetFreeSlotsForUser {
  constructor(
    @Inject(IUserRepository) private readonly userRepository: UserRepository,
  ) {}

  async execute(
    command: GetFreeSlotsForUserCommand,
  ): Promise<
    Result<
      Slot[],
      | UserNotFoundError
      | UserSuspendedError
      | UserInactiveError
      | InfrastructureError
    >
  > {
    const userResult = await this.userRepository.findById(command.userId);

    if (!userResult.ok) return err(userResult.error);

    // This route needs no sign-in, so a user is only answered for inside their own business.
    if (
      !userResult.value ||
      userResult.value.businessId !== command.businessId
    ) {
      return err<UserNotFoundError>({
        kind: 'user_not_found',
        message: `User not found by id: ${command.userId}`,
        by: 'id',
        value: command.userId,
        timestamp: new Date(),
      });
    }

    if (userResult.value.status === 'inactive') return err(USER_INACTIVE_ERR);

    if (userResult.value.status === 'suspended') return err(USER_SUSPENDED_ERR);

    const user = userResult.value;
    const weekDay = getWeekDay(command.date) as WeekDay;
    const dayHours = user.userWorkingHours[weekDay];

    // working day is off i.e monday is off
    if (!dayHours.enabled) return ok([]);

    // The working hours in UTC. `lookupEnd` is one buffer past closing, because
    // whatever starts within it still blocks the last slot of the day.
    const window = workingWindow(
      command.date,
      dayHours,
      command.businessTimezone,
      command.bufferTimeInMins,
    );

    // already booked bookings
    const bookedResult = await this.userRepository.findBookedSlotsForUser(
      command.userId,
      command.businessId,
      window.start,
      window.lookupEnd,
    );

    if (!bookedResult.ok) return err(bookedResult.error);

    // class sessions the user runs during the working window
    const classSessionsResult =
      await this.userRepository.findClassSessionSlotsForUser(
        command.userId,
        command.businessId,
        window.start,
        window.lookupEnd,
      );

    if (!classSessionsResult.ok) return err(classSessionsResult.error);

    // user breaks
    const breaksResult = await this.userRepository.findUserBreaks(
      command.userId,
      command.businessId,
      weekDay,
    );

    if (!breaksResult.ok) return err(breaksResult.error);

    // user timeoffs: the business's local day as UTC instants, so the lookup compares in UTC only
    const timeoffsResult = await this.userRepository.findUserTimeoffsBetween(
      command.userId,
      command.businessId,
      workingHourToUTC(command.date, '00:00', command.businessTimezone),
      workingHourToUTC(command.date, '24:00', command.businessTimezone),
    );

    if (!timeoffsResult.ok) return err(timeoffsResult.error);

    // The earliest bookable instant is now plus the business's lead time,
    // unless the caller is the dashboard, where staff can book at short notice.
    let earliestStartMs = Date.now();
    if (!command.ignoreLeadTime) {
      const policiesResult = await this.userRepository.findBookingTimePolicies(
        command.businessId,
      );
      if (!policiesResult.ok) return err(policiesResult.error);
      earliestStartMs = isoToMillis(
        bookingWindowRange(
          command.businessTimezone,
          policiesResult.value.leadTime,
          policiesResult.value.scheduleWindow,
          millisToIso(earliestStartMs),
        ).start,
      );
    } // just earliest time start time of the slots with lead time

    return ok(
      findFreeSlots({
        date: command.date,
        timezone: command.businessTimezone,
        dayHours,
        durationInMins: command.durationInMins,
        bufferTimeInMins: command.bufferTimeInMins,
        earliestStartMs,
        blocked: toBlockedTimes([
          ...bookedResult.value,
          ...classSessionsResult.value,
          ...timeoffsResult.value.map((timeoff) =>
            expandTimeoff(timeoff, command.businessTimezone),
          ),
        ]),
        breaks: breaksResult.value,
      }),
    );
  }
}

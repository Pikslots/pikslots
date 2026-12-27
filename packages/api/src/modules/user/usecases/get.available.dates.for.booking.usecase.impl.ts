import { Inject, Injectable } from '@nestjs/common';
import { err, IUserRepository, ok } from '@pikslots/domain';
import type {
  AvailableBookingDates,
  GetAvailableDatesCommand,
  GetAvailableDatesForBookingUseCase,
  InfrastructureError,
  Result,
  UserInactiveError,
  UserNotFoundError,
  UserRepository,
  UserSuspendedError,
  WeekDay,
} from '@pikslots/domain';
import {
  bookingWindowRange,
  createDatesWithinShedulingWindow,
  getWeekDay,
  isoToMillis,
  workingHourToUTC,
} from '@pikslots/datetime';
import { expandTimeoff } from 'src/shared/timeoff/expand.timeoff';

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
export class GetAvailableDatesForBookingUseCaseImpl implements GetAvailableDatesForBookingUseCase {
  constructor(
    @Inject(IUserRepository) private readonly userRepository: UserRepository,
  ) {}

  async execute(
    command: GetAvailableDatesCommand,
  ): Promise<
    Result<
      AvailableBookingDates,
      | UserNotFoundError
      | UserSuspendedError
      | UserInactiveError
      | InfrastructureError
    >
  > {
    const userResult = await this.userRepository.findById(command.userId);

    if (!userResult.ok) return err(userResult.error);

    if (!userResult.value) {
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

    const policiesResult = await this.userRepository.findBookingTimePolicies(
      command.businessId,
    );

    if (!policiesResult.ok) return err(policiesResult.error);

    const { leadTime, scheduleWindow } = policiesResult.value;

    const candidateDates = createDatesWithinShedulingWindow(
      command.businessTimezone,
      scheduleWindow,
    );

    // Now plus the lead time: no slot may start before it.
    const earliestStartMs = isoToMillis(
      bookingWindowRange(command.businessTimezone, leadTime, scheduleWindow)
        .start,
    );

    if (candidateDates.length === 0) return ok({ dates: [] });

    const rangeStart = workingHourToUTC(
      candidateDates[0],
      '00:00',
      command.businessTimezone,
    );
    const rangeEnd = workingHourToUTC(
      candidateDates[candidateDates.length - 1],
      '23:59',
      command.businessTimezone,
    );

    const timeoffsResult = await this.userRepository.findUserTimeoffsForRange(
      command.userId,
      command.businessId,
      rangeStart,
      rangeEnd,
    );

    if (!timeoffsResult.ok) return err(timeoffsResult.error);

    const timeoffs = timeoffsResult.value
      .flatMap((timeoff) => expandTimeoff(timeoff, rangeStart, rangeEnd))
      .map((slot) => ({
        startMs: isoToMillis(slot.startTime),
        endMs: isoToMillis(slot.endTime),
      }));

    const dates: string[] = [];

    //   check: user working hours is not off on that day
    //   check: no single time off covers all the working hours of that day
    for (const date of candidateDates) {
      const weekDay = getWeekDay(date) as WeekDay;
      const dayHours = userResult.value.userWorkingHours[weekDay];

      // Working day is off, e.g. monday is off.
      if (!dayHours.enabled) continue;

      // The whole working day is inside the lead time.
      const closesAtMs = isoToMillis(
        workingHourToUTC(date, dayHours.closeTime, command.businessTimezone),
      );
      if (closesAtMs <= earliestStartMs) continue;

      // One time off covers all the working hours.
      const opensAtMs = isoToMillis(
        workingHourToUTC(date, dayHours.openTime, command.businessTimezone),
      );
      if (
        timeoffs.some(
          ({ startMs, endMs }) => startMs <= opensAtMs && endMs >= closesAtMs,
        )
      )
        continue;

      dates.push(date);
    }

    return ok({ dates });
  }
}

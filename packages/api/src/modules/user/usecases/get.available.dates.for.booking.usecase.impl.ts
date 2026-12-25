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
  formatIsoInTimezone,
  getWeekDay,
  isoToMillis,
  workingHourToUTC,
} from '@pikslots/datetime';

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

    const timeoffsResult =
      await this.userRepository.findUserTimeoffsWithinShedulingWindow(
        command.userId,
        command.businessId,
        candidateDates[0],
        candidateDates[candidateDates.length - 1],
      );

    if (!timeoffsResult.ok) return err(timeoffsResult.error);

    const allDayBlock = new Set<string>();

    for (const timeoff of timeoffsResult.value) {
      const timeoffStartDate = `${timeoff.startDateTime.slice(0, 10)}T00:00:00.000Z`;
      const timeoffEndDate = `${timeoff.endDateTime.slice(0, 10)}T00:00:00.000Z`;

      const timezoneCurrentDate = formatIsoInTimezone(
        timeoffStartDate,
        command.businessTimezone,
        'yyyy-MM-dd',
      );

      const timezoneEndDate = formatIsoInTimezone(
        timeoffEndDate,
        command.businessTimezone,
        'yyyy-MM-dd',
      );

      const current = new Date(timezoneCurrentDate);
      const end = new Date(timezoneEndDate);

      if (timeoff.allDay) {
        allDayBlock.add(current.toISOString().slice(0, 10));
      }

      while (current < end) {
        allDayBlock.add(current.toISOString().slice(0, 10));
        current.setUTCDate(current.getUTCDate() + 1);
      }
    }
    const dates: string[] = [];

    //   check: user working hours is not off on that day
    //   check:  an all day timeoff blocks the whole day hence  should be not pushed on dates array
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

      // An all-day timeoff blocks the whole day.
      if (allDayBlock.has(date)) continue;

      dates.push(date);
    }

    return ok({ dates });
  }
}

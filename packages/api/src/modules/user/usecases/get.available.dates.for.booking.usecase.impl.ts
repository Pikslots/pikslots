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
  findFreeSlots,
  getWeekDay,
  isoToMillis,
  millisToIso,
  toBlockedTimes,
  workingHourToUTC,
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

    const firstDate = candidateDates[0];
    const lastDate = candidateDates[candidateDates.length - 1];
    const rangeStart = workingHourToUTC(
      firstDate,
      '00:00',
      command.businessTimezone,
    );
    // One buffer past the last day, because whatever starts in it still blocks
    // that day's last slot.
    const rangeEnd = millisToIso(
      isoToMillis(
        workingHourToUTC(lastDate, '23:59', command.businessTimezone),
      ) +
        command.bufferTimeInMins * 60_000,
    );

    // Read once for the whole range, then worked out per day in memory.
    const [bookedResult, classSessionsResult, breaksResult, timeoffsResult] =
      await Promise.all([
        this.userRepository.findBookedSlotsForUser(
          command.userId,
          command.businessId,
          rangeStart,
          rangeEnd,
        ),
        this.userRepository.findClassSessionSlotsForUser(
          command.userId,
          command.businessId,
          rangeStart,
          rangeEnd,
        ),
        this.userRepository.findUserBreaks(command.userId, command.businessId),
        this.userRepository.findUserTimeoffsWithinShedulingWindow(
          command.userId,
          command.businessId,
          firstDate,
          lastDate,
        ),
      ]);

    if (!bookedResult.ok) return err(bookedResult.error);
    if (!classSessionsResult.ok) return err(classSessionsResult.error);
    if (!breaksResult.ok) return err(breaksResult.error);
    if (!timeoffsResult.ok) return err(timeoffsResult.error);

    const blocked = toBlockedTimes([
      ...bookedResult.value,
      ...classSessionsResult.value,
      ...timeoffsResult.value.map((timeoff) =>
        expandTimeoff(timeoff, command.businessTimezone),
      ),
    ]);
    const { userWorkingHours } = userResult.value;

    // Offer a date only when it has at least one free slot.
    const dates = candidateDates.filter(
      (date) =>
        findFreeSlots({
          date,
          timezone: command.businessTimezone,
          dayHours: userWorkingHours[getWeekDay(date) as WeekDay],
          durationInMins: command.durationInMins,
          bufferTimeInMins: command.bufferTimeInMins,
          earliestStartMs,
          blocked,
          breaks: breaksResult.value,
        }).length > 0,
    );

    return ok({ dates });
  }
}

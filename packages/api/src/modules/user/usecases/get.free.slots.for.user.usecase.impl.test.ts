import { Test, TestingModule } from '@nestjs/testing';
import {
  err,
  InfrastructureError,
  IUserRepository,
  ok,
  ShedulingWindow,
  Slot,
  User,
  UserNotFoundError,
  WeekDay,
} from '@pikslots/domain';
import { getWeekDay, workingHourToUTC } from '@pikslots/datetime';
import { UserRepositoryTestImpl } from '../repository/user.repository.fake.impl';
import { GetFreeSlotsForUserUseCaseImpl } from './get.free.slots.for.user.usecase.impl';
import { TeamMemberSlotsService } from '../services/team.member.slots.service';

const TEST_DATE = '2026-08-10';
const TEST_TIMEZONE = 'UTC';
const TEST_WEEKDAY = getWeekDay(TEST_DATE) as WeekDay;

const toUtc = (time: string) =>
  workingHourToUTC(TEST_DATE, time, TEST_TIMEZONE);

const ALL_DAYS_ENABLED_9_TO_5 = {
  monday: { enabled: true, openTime: '09:00', closeTime: '17:00' },
  tuesday: { enabled: true, openTime: '09:00', closeTime: '17:00' },
  wednesday: { enabled: true, openTime: '09:00', closeTime: '17:00' },
  thursday: { enabled: true, openTime: '09:00', closeTime: '17:00' },
  friday: { enabled: true, openTime: '09:00', closeTime: '17:00' },
  saturday: { enabled: true, openTime: '09:00', closeTime: '17:00' },
  sunday: { enabled: true, openTime: '09:00', closeTime: '17:00' },
};

function buildUser(
  overrides: {
    status?: User['status'];
    workingHours?: typeof ALL_DAYS_ENABLED_9_TO_5;
  } = {},
): User {
  const user = User.create({
    id: 'user-under-test',
    username: 'user_under_test',
    password: 'hashed',
    businessId: 'business-1',
    name: { firstName: 'Test', lastName: 'User' },
    email: 'test-user@pikslots.com',
    phone: '+10000000000',
    role: 'Standard',
    bookingUrl: 'test-user',
    createdBy: 'system',
  }).updateWorkingHours({
    userWorkingHours: overrides.workingHours ?? ALL_DAYS_ENABLED_9_TO_5,
    updatedBy: 'system',
  });

  if (!overrides.status || overrides.status === 'invited') return user;

  // Reach into the entity via reconstitute so we can force an arbitrary status.
  return User.reconstitute({
    id: user.id,
    username: user.username,
    password: user.password,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    status: overrides.status,
    avatarUrl: user.avatarUrl,
    emailVerified: user.emailVerified,
    bookingUrl: user.bookingUrl,
    notificationPreferences: user.notificationPreferences,
    appointmentReminders: user.appointmentReminders,
    userWorkingHours: user.userWorkingHours,
    lastLoginAt: user.lastLoginAt,
    suspendedReason: user.suspendedReason,
    invitedAt: user.invitedAt,
    inviteTokenId: user.inviteTokenId,
    businessId: user.businessId,
    createdAt: user.createdAt,
    createdBy: user.createdBy,
    updatedAt: user.updatedAt,
    updatedBy: user.updatedBy,
    deletedAt: user.deletedAt,
    deletedBy: user.deletedBy,
    isDeleted: user.isDeleted,
  });
}

function buildCommand(
  overrides: Partial<{
    userId: string;
    businessId: string;
    date: string;
    durationInMins: number;
    bufferTimeInMins: number;
    businessTimezone: string;
    ignoreLeadTime: boolean;
  }> = {},
) {
  return {
    userId: 'user-under-test',
    businessId: 'business-1',
    date: TEST_DATE,
    durationInMins: 60,
    bufferTimeInMins: 0,
    businessTimezone: TEST_TIMEZONE,
    ...overrides,
  };
}

const INFRA_ERROR: InfrastructureError = {
  kind: 'infrastructure',
  message: 'DB unreachable',
  timestamp: new Date(),
  cause: new Error('boom'),
};

describe('GetFreeSlotsForUserUseCaseImpl', () => {
  let useCase: GetFreeSlotsForUserUseCaseImpl;
  let repository: UserRepositoryTestImpl;

  beforeEach(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        GetFreeSlotsForUserUseCaseImpl,
        TeamMemberSlotsService,
        { provide: IUserRepository, useClass: UserRepositoryTestImpl },
      ],
    }).compile();

    useCase = moduleRef.get(GetFreeSlotsForUserUseCaseImpl);
    repository = moduleRef.get(IUserRepository);

    jest.spyOn(repository, 'findById').mockResolvedValue(ok(buildUser()));

    // Fix "now" to midnight UTC on TEST_DATE so the window-start clamping
    // (which compares against the real wall clock) never kicks in for tests
    // that aren't specifically exercising that behavior. Tests that do
    // exercise it override this with their own mockReturnValue.
    jest.spyOn(Date, 'now').mockReturnValue(new Date(toUtc('00:00')).getTime());
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('user lookup failures', () => {
    it('propagates an InfrastructureError from findById', async () => {
      jest
        .spyOn(repository, 'findById')
        .mockResolvedValueOnce(err(INFRA_ERROR));

      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error).toEqual(INFRA_ERROR);
    });

    it('returns user_not_found when the user does not exist', async () => {
      jest.spyOn(repository, 'findById').mockResolvedValueOnce(ok(null));

      const result = await useCase.execute(
        buildCommand({ userId: 'non-existent' }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.kind).toBe('user_not_found');
        expect((result.error as UserNotFoundError).by).toBe('id');
        expect((result.error as UserNotFoundError).value).toBe('non-existent');
      }
    });

    it('returns user_not_found when the user belongs to another business', async () => {
      const lookupSpy = jest.spyOn(repository, 'findBookedSlotsForUser');

      const result = await useCase.execute(
        buildCommand({ businessId: 'business-2' }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.kind).toBe('user_not_found');
      expect(lookupSpy).not.toHaveBeenCalled();
    });

    it('returns user_inactive when the user is inactive', async () => {
      jest
        .spyOn(repository, 'findById')
        .mockResolvedValueOnce(ok(buildUser({ status: 'inactive' })));

      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.kind).toBe('user_inactive');
    });

    it('returns user_suspended when the user is suspended', async () => {
      jest
        .spyOn(repository, 'findById')
        .mockResolvedValueOnce(ok(buildUser({ status: 'suspended' })));

      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.kind).toBe('user_suspended');
    });
  });

  describe('non-working day', () => {
    it('returns an empty array and skips other lookups when the day is disabled', async () => {
      const workingHours = {
        ...ALL_DAYS_ENABLED_9_TO_5,
        [TEST_WEEKDAY]: {
          enabled: false,
          openTime: '09:00',
          closeTime: '17:00',
        },
      };
      jest
        .spyOn(repository, 'findById')
        .mockResolvedValueOnce(ok(buildUser({ workingHours })));

      const bookedSpy = jest.spyOn(repository, 'findBookedSlotsForUser');
      const breaksSpy = jest.spyOn(repository, 'findUserBreaks');
      const timeoffsSpy = jest.spyOn(repository, 'findUserTimeoffsForRange');

      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(true);
      if (result.ok) expect(result.value).toEqual([]);

      expect(bookedSpy).not.toHaveBeenCalled();
      expect(breaksSpy).not.toHaveBeenCalled();
      expect(timeoffsSpy).not.toHaveBeenCalled();
    });
  });

  describe('time off lookup', () => {
    it("asks for the working hours of the business's local day as UTC instants", async () => {
      const timeoffsSpy = jest.spyOn(repository, 'findUserTimeoffsForRange');

      await useCase.execute(
        buildCommand({ date: '2027-01-04', businessTimezone: 'Asia/Karachi' }),
      );

      expect(timeoffsSpy).toHaveBeenCalledWith(
        'user-under-test',
        'business-1',
        '2027-01-04T04:00:00.000Z', // 09:00 on 4 Jan in UTC+5
        '2027-01-04T12:00:00.000Z',
      );
    });
  });

  describe('downstream repository failures', () => {
    it('propagates an InfrastructureError from findBookedSlotsForUser', async () => {
      jest
        .spyOn(repository, 'findBookedSlotsForUser')
        .mockResolvedValueOnce(err(INFRA_ERROR));

      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error).toEqual(INFRA_ERROR);
    });

    it('propagates an InfrastructureError from findClassSessionSlotsForUser', async () => {
      jest
        .spyOn(repository, 'findClassSessionSlotsForUser')
        .mockResolvedValueOnce(err(INFRA_ERROR));

      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error).toEqual(INFRA_ERROR);
    });

    it('propagates an InfrastructureError from findUserBreaks', async () => {
      jest
        .spyOn(repository, 'findUserBreaks')
        .mockResolvedValueOnce(err(INFRA_ERROR));

      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error).toEqual(INFRA_ERROR);
    });

    it('propagates an InfrastructureError from findUserTimeoffsForRange', async () => {
      jest
        .spyOn(repository, 'findUserTimeoffsForRange')
        .mockResolvedValueOnce(err(INFRA_ERROR));

      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error).toEqual(INFRA_ERROR);
    });
  });

  describe('all-day timeoff', () => {
    it('returns an empty array when an all-day timeoff exists, ignoring its stored start/end', async () => {
      jest.spyOn(repository, 'findUserTimeoffsForRange').mockResolvedValueOnce(
        ok([
          {
            title: 'Vacation',
            startDateTime: toUtc('09:00'),
            endDateTime: toUtc('09:15'), // deliberately narrow — should still block the whole day
            allDay: true,
            timeZone: TEST_TIMEZONE,
            recurrence: null,
          },
        ]),
      );

      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(true);
      if (result.ok) expect(result.value).toEqual([]);
    });

    it('returns an empty array when an all-day timeoff is mixed with bookings/breaks', async () => {
      jest
        .spyOn(repository, 'findBookedSlotsForUser')
        .mockResolvedValueOnce(
          ok([{ startTime: toUtc('10:00'), endTime: toUtc('11:00') }]),
        );
      jest.spyOn(repository, 'findUserTimeoffsForRange').mockResolvedValueOnce(
        ok([
          {
            title: 'Sick day',
            startDateTime: toUtc('09:00'),
            endDateTime: toUtc('17:00'),
            allDay: true,
            timeZone: TEST_TIMEZONE,
            recurrence: null,
          },
        ]),
      );

      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(true);
      if (result.ok) expect(result.value).toEqual([]);
    });
  });

  describe('repeating timeoff', () => {
    // TEST_DATE is Monday 10 August 2026
    it.each([
      ['daily', '2026-08-01', 'FREQ=DAILY'],
      ['weekly', '2026-07-27', 'FREQ=WEEKLY'],
      ['monthly', '2026-05-10', 'FREQ=MONTHLY'],
      ['yearly', '2024-08-10', 'FREQ=YEARLY'],
    ])('blocks a later %s repeat', async (_name, firstDate, recurrence) => {
      jest.spyOn(repository, 'findUserTimeoffsForRange').mockResolvedValueOnce(
        ok([
          {
            title: 'Afternoon off',
            startDateTime: `${firstDate}T14:00:00.000Z`,
            endDateTime: `${firstDate}T17:00:00.000Z`,
            allDay: false,
            timeZone: TEST_TIMEZONE,
            recurrence,
          },
        ]),
      );

      const result = await useCase.execute(buildCommand());

      expect(result.ok && result.value.map((slot) => slot.startTime)).toEqual(
        ['09:00', '10:00', '11:00', '12:00', '13:00'].map(toUtc),
      );
    });

    it('leaves a day the rule does not reach free', async () => {
      jest.spyOn(repository, 'findUserTimeoffsForRange').mockResolvedValueOnce(
        ok([
          {
            title: 'Tuesdays off',
            startDateTime: '2026-07-28T00:00:00.000Z',
            endDateTime: '2026-07-28T00:00:00.000Z',
            allDay: true,
            timeZone: TEST_TIMEZONE,
            recurrence: 'FREQ=WEEKLY',
          },
        ]),
      );

      const result = await useCase.execute(buildCommand());

      expect(result.ok && result.value).toHaveLength(8);
    });
  });

  describe('slot generation', () => {
    it('generates back-to-back slots spanning the full working window when nothing is blocked', async () => {
      const result = await useCase.execute(
        buildCommand({ durationInMins: 60, bufferTimeInMins: 0 }),
      );

      expect(result.ok).toBe(true);

      if (!result.ok) return;

      const expected: Slot[] = [
        '09:00',
        '10:00',
        '11:00',
        '12:00',
        '13:00',
        '14:00',
        '15:00',
        '16:00',
      ].map((start, i) => {
        const startTime = toUtc(start);
        const endHour = 10 + i;
        const endTime = toUtc(`${endHour}:00`);
        return { startTime, endTime };
      });

      expect(result.value).toEqual(expected);
    });

    it('excludes a slot that overlaps a class session the user runs', async () => {
      const classSpy = jest
        .spyOn(repository, 'findClassSessionSlotsForUser')
        .mockResolvedValueOnce(
          ok([{ startTime: toUtc('10:00'), endTime: toUtc('11:00') }]),
        );

      const result = await useCase.execute(buildCommand());

      expect(classSpy).toHaveBeenCalledWith(
        'user-under-test',
        'business-1',
        toUtc('09:00'),
        toUtc('17:00'),
      );
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      const starts = result.value.map((slot) => slot.startTime);
      expect(starts).toHaveLength(7);
      expect(starts).not.toContain(toUtc('10:00'));
    });

    it('looks up bookings and classes by time, up to one buffer past closing', async () => {
      const bookedSpy = jest.spyOn(repository, 'findBookedSlotsForUser');
      const classSpy = jest.spyOn(repository, 'findClassSessionSlotsForUser');

      await useCase.execute(buildCommand({ bufferTimeInMins: 15 }));

      const expected = [
        'user-under-test',
        'business-1',
        toUtc('09:00'),
        toUtc('17:15'),
      ];
      expect(bookedSpy).toHaveBeenCalledWith(...expected);
      expect(classSpy).toHaveBeenCalledWith(...expected);
    });

    it('excludes a slot that overlaps an existing booking', async () => {
      jest
        .spyOn(repository, 'findBookedSlotsForUser')
        .mockResolvedValueOnce(
          ok([{ startTime: toUtc('10:00'), endTime: toUtc('11:00') }]),
        );

      const result = await useCase.execute(
        buildCommand({ durationInMins: 60, bufferTimeInMins: 0 }),
      );

      expect(result.ok).toBe(true);
      if (!result.ok) return;

      expect(
        result.value.some((slot) => slot.startTime === toUtc('10:00')),
      ).toBe(false);
      expect(result.value).toHaveLength(7);
    });

    it('excludes a slot that overlaps a user break', async () => {
      // UserBreak times from the repository are plain 'HH:mm' — the usecase
      // itself converts them to UTC via workingHourToUTC.
      jest.spyOn(repository, 'findUserBreaks').mockResolvedValueOnce(
        ok([
          {
            day: TEST_WEEKDAY,
            startTime: '13:00',
            endTime: '13:30',
          },
        ]),
      );

      const result = await useCase.execute(
        buildCommand({ durationInMins: 60, bufferTimeInMins: 0 }),
      );

      expect(result.ok).toBe(true);
      if (!result.ok) return;

      expect(
        result.value.some((slot) => slot.startTime === toUtc('13:00')),
      ).toBe(false);
      expect(result.value).toHaveLength(7);
    });

    it('excludes a slot that overlaps a non-all-day timeoff', async () => {
      jest.spyOn(repository, 'findUserTimeoffsForRange').mockResolvedValueOnce(
        ok([
          {
            title: 'Appointment',
            startDateTime: toUtc('15:00'),
            endDateTime: toUtc('16:00'),
            allDay: false,
            timeZone: TEST_TIMEZONE,
            recurrence: null,
          },
        ]),
      );

      const result = await useCase.execute(
        buildCommand({ durationInMins: 60, bufferTimeInMins: 0 }),
      );

      expect(result.ok).toBe(true);
      if (!result.ok) return;

      expect(
        result.value.some((slot) => slot.startTime === toUtc('15:00')),
      ).toBe(false);
      expect(result.value).toHaveLength(7);
    });

    it('excludes a slot whose buffer runs into a booking even without a direct time overlap', async () => {
      // Window 09:00-11:00, duration 15m, buffer 45m => candidate starts stepped
      // 60m apart: 09:00 and 10:00. Booking 09:30-09:45 doesn't directly overlap
      // either candidate, but the 45m trailing buffer on the 09:00 slot reaches
      // into the booking, so only the 10:00 slot should survive.
      const workingHours = {
        ...ALL_DAYS_ENABLED_9_TO_5,
        [TEST_WEEKDAY]: {
          enabled: true,
          openTime: '09:00',
          closeTime: '11:00',
        },
      };
      jest
        .spyOn(repository, 'findById')
        .mockResolvedValueOnce(ok(buildUser({ workingHours })));
      jest
        .spyOn(repository, 'findBookedSlotsForUser')
        .mockResolvedValueOnce(
          ok([{ startTime: toUtc('09:30'), endTime: toUtc('09:45') }]),
        );

      const result = await useCase.execute(
        buildCommand({ durationInMins: 15, bufferTimeInMins: 45 }),
      );

      expect(result.ok).toBe(true);
      if (!result.ok) return;

      expect(result.value).toEqual([
        { startTime: toUtc('10:00'), endTime: toUtc('10:15') },
      ]);
    });

    it('drops a trailing partial slot when the duration does not evenly divide the window', async () => {
      const workingHours = {
        ...ALL_DAYS_ENABLED_9_TO_5,
        [TEST_WEEKDAY]: {
          enabled: true,
          openTime: '09:00',
          closeTime: '10:00',
        },
      };
      jest
        .spyOn(repository, 'findById')
        .mockResolvedValueOnce(ok(buildUser({ workingHours })));

      const result = await useCase.execute(
        buildCommand({ durationInMins: 40, bufferTimeInMins: 0 }),
      );

      expect(result.ok).toBe(true);
      if (!result.ok) return;

      expect(result.value).toEqual([
        { startTime: toUtc('09:00'), endTime: toUtc('09:40') },
      ]);
    });

    it('returns an empty array when the whole window is blocked', async () => {
      jest
        .spyOn(repository, 'findBookedSlotsForUser')
        .mockResolvedValueOnce(
          ok([{ startTime: toUtc('09:00'), endTime: toUtc('17:00') }]),
        );

      const result = await useCase.execute(
        buildCommand({ durationInMins: 60, bufferTimeInMins: 0 }),
      );

      expect(result.ok).toBe(true);
      if (result.ok) expect(result.value).toEqual([]);
    });

    it('keeps the grid from opening time and drops the slots that start before now', async () => {
      const nowIso = toUtc('11:15');
      jest.spyOn(Date, 'now').mockReturnValue(new Date(nowIso).getTime());

      const result = await useCase.execute(
        buildCommand({ durationInMins: 60, bufferTimeInMins: 0 }),
      );

      expect(result.ok).toBe(true);
      if (!result.ok) return;

      expect(result.value).toEqual([
        { startTime: toUtc('12:00'), endTime: toUtc('13:00') },
        { startTime: toUtc('13:00'), endTime: toUtc('14:00') },
        { startTime: toUtc('14:00'), endTime: toUtc('15:00') },
        { startTime: toUtc('15:00'), endTime: toUtc('16:00') },
        { startTime: toUtc('16:00'), endTime: toUtc('17:00') },
      ]);
    });

    it('returns an empty array when now is already past the working window', async () => {
      jest
        .spyOn(Date, 'now')
        .mockReturnValue(new Date(toUtc('18:00')).getTime());

      const result = await useCase.execute(
        buildCommand({ durationInMins: 60, bufferTimeInMins: 0 }),
      );

      expect(result.ok).toBe(true);
      if (result.ok) expect(result.value).toEqual([]);
    });
  });

  describe('lead time', () => {
    const withLeadTime = (leadTime: ShedulingWindow) =>
      jest
        .spyOn(repository, 'findBookingTimePolicies')
        .mockResolvedValue(
          ok({ leadTime, scheduleWindow: { unit: 'days', value: 30 } }),
        );

    beforeEach(() => {
      jest
        .spyOn(Date, 'now')
        .mockReturnValue(new Date(toUtc('09:00')).getTime());
    });

    it('starts at the first slot on the grid after now plus a lead time in minutes', async () => {
      withLeadTime({ unit: 'minutes', value: 30 });

      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(true);
      if (result.ok) expect(result.value[0].startTime).toBe(toUtc('10:00'));
    });

    it('offers a slot that starts exactly when the lead time ends', async () => {
      withLeadTime({ unit: 'minutes', value: 60 });

      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(true);
      if (result.ok) expect(result.value[0].startTime).toBe(toUtc('10:00'));
    });

    it('starts at now plus a lead time in hours', async () => {
      withLeadTime({ unit: 'hours', value: 2 });

      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(true);
      if (result.ok) expect(result.value[0].startTime).toBe(toUtc('11:00'));
    });

    it('offers nothing in the next 24 hours with a lead time of 1 day', async () => {
      withLeadTime({ unit: 'days', value: 1 });

      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(true);
      if (result.ok) expect(result.value).toEqual([]);
    });

    it('offers slots inside the lead time when ignoreLeadTime is set, without reading the policies', async () => {
      const policiesSpy = withLeadTime({ unit: 'days', value: 1 });

      const result = await useCase.execute(
        buildCommand({ ignoreLeadTime: true }),
      );

      expect(result.ok).toBe(true);
      if (result.ok) expect(result.value[0].startTime).toBe(toUtc('09:00'));
      expect(policiesSpy).not.toHaveBeenCalled();
    });

    it('propagates an InfrastructureError from findBookingTimePolicies', async () => {
      jest
        .spyOn(repository, 'findBookingTimePolicies')
        .mockResolvedValueOnce(err(INFRA_ERROR));

      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error).toEqual(INFRA_ERROR);
    });
  });
});

import { Test } from '@nestjs/testing';
import { IUserRepository, ok } from '@pikslots/domain';
import { UserRepositoryTestImpl } from '../repository/user.repository.fake.impl';
import { TeamMemberSlotsService } from './team.member.slots.service';

// user-standard-1 works Monday to Friday, 09:00 to 17:00. 2026-12-16 is a Wednesday.
const at = (time: string) => `2026-12-16T${time}:00.000Z`;

describe('TeamMemberSlotsService', () => {
  let service: TeamMemberSlotsService;
  let repository: UserRepositoryTestImpl;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        TeamMemberSlotsService,
        { provide: IUserRepository, useClass: UserRepositoryTestImpl },
      ],
    }).compile();

    service = moduleRef.get(TeamMemberSlotsService);
    repository = moduleRef.get(IUserRepository);
    // Nothing booked unless a test says so
    jest.spyOn(repository, 'findBookedSlotsForUser').mockResolvedValue(ok([]));
    jest
      .spyOn(repository, 'findClassSessionSlotsForUser')
      .mockResolvedValue(ok([]));
    jest.spyOn(repository, 'findUserBreaks').mockResolvedValue(ok([]));
    jest
      .spyOn(repository, 'findUserTimeoffsForRange')
      .mockResolvedValue(ok([]));
  });

  const booked = (start: string, end: string) =>
    jest
      .spyOn(repository, 'findBookedSlotsForUser')
      .mockResolvedValue(ok([{ startTime: at(start), endTime: at(end) }]));

  const isFreeSlot = async (
    start: string,
    overrides: Partial<
      Parameters<TeamMemberSlotsService['isFreeSlot']>[0]
    > = {},
  ) => {
    const result = await service.isFreeSlot({
      userId: 'user-standard-1',
      businessId: 'business-1',
      startTime: at(start),
      timeZone: 'UTC',
      durationInMins: 30,
      bufferTimeInMins: 0,
      ...overrides,
    });
    if (!result.ok) throw new Error(result.error.message);
    return result.value;
  };

  describe('isFreeSlot', () => {
    it('takes a time on the slot grid and refuses one off it', async () => {
      expect(await isFreeSlot('10:00')).toBe(true);
      expect(await isFreeSlot('10:30')).toBe(true);
      expect(await isFreeSlot('10:37')).toBe(false);
      expect(await isFreeSlot('10:15')).toBe(false);
    });

    it('steps the grid by duration plus buffer', async () => {
      const service45 = { durationInMins: 45, bufferTimeInMins: 15 };

      expect(await isFreeSlot('10:00', service45)).toBe(true);
      expect(await isFreeSlot('10:30', service45)).toBe(false);
    });

    it('refuses a time outside the working hours or on a day off', async () => {
      expect(await isFreeSlot('03:00')).toBe(false);
      expect(await isFreeSlot('17:00')).toBe(false);
      // 2026-12-19 is a Saturday
      const saturday = await service.isFreeSlot({
        userId: 'user-standard-1',
        businessId: 'business-1',
        startTime: '2026-12-19T10:00:00.000Z',
        timeZone: 'UTC',
        durationInMins: 30,
        bufferTimeInMins: 0,
      });
      expect(saturday).toEqual(ok(false));
    });

    it('reads the day and the working hours in the business time zone', async () => {
      // 15:00 UTC is 09:00 in Chicago; 10:00 UTC is 04:00 there
      expect(await isFreeSlot('15:00', { timeZone: 'America/Chicago' })).toBe(
        true,
      );
      expect(await isFreeSlot('10:00', { timeZone: 'America/Chicago' })).toBe(
        false,
      );
    });

    it('refuses a time during a break', async () => {
      jest
        .spyOn(repository, 'findUserBreaks')
        .mockResolvedValue(
          ok([{ day: 'wednesday', startTime: '12:00', endTime: '13:00' }]),
        );

      expect(await isFreeSlot('12:30')).toBe(false);
      expect(await isFreeSlot('13:00')).toBe(true);
    });

    it('refuses a time another booking has, and one inside the buffer before it', async () => {
      booked('11:00', '11:30');

      expect(await isFreeSlot('11:00')).toBe(false);
      expect(await isFreeSlot('10:30')).toBe(true);
      // 40-minute steps: 09:00, 09:40, 10:20 (ends 10:50, buffer runs to 11:00), 11:00
      const buffered = { durationInMins: 30, bufferTimeInMins: 10 };
      expect(await isFreeSlot('10:20', buffered)).toBe(true);
      booked('10:55', '11:25');
      expect(await isFreeSlot('10:20', buffered)).toBe(false);
    });

    it("leaves out the booking that is being moved, but not someone else's", async () => {
      booked('10:00', '11:00');
      const hour = { durationInMins: 60 };

      expect(await isFreeSlot('10:00', hour)).toBe(false);
      expect(
        await isFreeSlot('10:00', {
          ...hour,
          ignore: { startTime: at('10:00'), endTime: at('11:00') },
        }),
      ).toBe(true);
      expect(
        await isFreeSlot('10:00', {
          ...hour,
          ignore: { startTime: at('14:00'), endTime: at('15:00') },
        }),
      ).toBe(false);
    });

    it('has no slot for a team member of another business or one who does not exist', async () => {
      expect(await isFreeSlot('10:00', { businessId: 'business-2' })).toBe(
        false,
      );
      expect(await isFreeSlot('10:00', { userId: 'user-missing' })).toBe(false);
    });

    it('has no slot for a duration of zero', async () => {
      expect(await isFreeSlot('10:00', { durationInMins: 0 })).toBe(false);
    });
  });
});

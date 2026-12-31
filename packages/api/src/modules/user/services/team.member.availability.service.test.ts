import { Test } from '@nestjs/testing';
import { IUserRepository, ok } from '@pikslots/domain';
import type { UserTimeoff } from '@pikslots/domain';
import { UserRepositoryTestImpl } from '../repository/user.repository.fake.impl';
import { TeamMemberAvailabilityService } from './team.member.availability.service';

// user-standard-1 works Monday to Friday, 09:00 to 17:00. 2026-12-16 is a Wednesday.
const at = (time: string) => `2026-12-16T${time}:00.000Z`;

describe('TeamMemberAvailabilityService', () => {
  let service: TeamMemberAvailabilityService;
  let repository: UserRepositoryTestImpl;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        TeamMemberAvailabilityService,
        { provide: IUserRepository, useClass: UserRepositoryTestImpl },
      ],
    }).compile();

    service = moduleRef.get(TeamMemberAvailabilityService);
    repository = moduleRef.get(IUserRepository);
  });

  const reasons = async (start: string, end: string, timeZone = 'UTC') => {
    const result = await service.findUnavailableReasons({
      userId: 'user-standard-1',
      businessId: 'business-1',
      startTime: at(start),
      endTime: at(end),
      timeZone,
    });
    if (!result.ok) throw new Error(result.error.message);
    return result.value;
  };

  it('finds nothing wrong with a time inside the working hours', async () => {
    expect(await reasons('10:00', '11:00')).toEqual([]);
  });

  it('reports a time outside the working hours, read in the business time zone', async () => {
    expect(await reasons('17:30', '18:00')).toEqual(['outside_working_hours']);
    // 10:00 UTC is 04:00 in Chicago
    expect(await reasons('10:00', '11:00', 'America/Chicago')).toEqual([
      'outside_working_hours',
    ]);
  });

  it('reports a break on that weekday', async () => {
    jest.spyOn(repository, 'findUserBreaks').mockResolvedValue(
      ok([
        { day: 'wednesday', startTime: '12:00', endTime: '13:00' },
        { day: 'thursday', startTime: '10:00', endTime: '11:00' },
      ]),
    );

    expect(await reasons('12:30', '13:30')).toEqual(['break']);
    expect(await reasons('10:00', '11:00')).toEqual([]);
  });

  it('reports time off, including one that repeats', async () => {
    const weeklyAfternoonOff: UserTimeoff = {
      title: 'Study leave',
      startDateTime: '2026-12-02T14:00:00.000Z', // a Wednesday, two weeks earlier
      endDateTime: '2026-12-02T17:00:00.000Z',
      allDay: false,
      timeZone: 'UTC',
      recurrence: 'FREQ=WEEKLY',
    };
    jest
      .spyOn(repository, 'findUserTimeoffsForRange')
      .mockResolvedValue(ok([weeklyAfternoonOff]));

    expect(await reasons('15:00', '16:00')).toEqual(['time_off']);
    expect(await reasons('10:00', '11:00')).toEqual([]);
  });

  it('finds nothing for a team member that does not exist', async () => {
    const result = await service.findUnavailableReasons({
      userId: 'user-missing',
      businessId: 'business-1',
      startTime: at('03:00'),
      endTime: at('04:00'),
      timeZone: 'UTC',
    });

    expect(result).toEqual(ok([]));
  });
});

import type { UserTimeoff } from '@pikslots/domain';
import { expandTimeoff } from './expand.timeoff';

const timeoff = (overrides: Partial<UserTimeoff> = {}): UserTimeoff => ({
  title: 'Off',
  startDateTime: '2026-01-02T14:00:00.000Z', // a Friday
  endDateTime: '2026-01-02T17:00:00.000Z',
  allDay: false,
  timeZone: 'UTC',
  recurrence: null,
  ...overrides,
});

const starts = (entry: UserTimeoff, from: string, to: string) =>
  expandTimeoff(entry, from, to).map((slot) => slot.startTime.slice(0, 16));

describe('expandTimeoff', () => {
  it('returns a single time off only when it overlaps the range', () => {
    const entry = timeoff();
    expect(
      expandTimeoff(entry, '2026-01-02T16:00:00Z', '2026-01-02T18:00:00Z'),
    ).toEqual([{ startTime: entry.startDateTime, endTime: entry.endDateTime }]);
    expect(
      expandTimeoff(entry, '2026-01-02T17:00:00Z', '2026-01-03T00:00:00Z'),
    ).toEqual([]);
  });

  it.each([
    ['FREQ=DAILY', ['2026-01-02', '2026-01-03', '2026-01-04']],
    ['FREQ=WEEKLY', ['2026-01-02']],
    ['FREQ=DAILY;INTERVAL=2', ['2026-01-02', '2026-01-04']],
    ['FREQ=DAILY;COUNT=2', ['2026-01-02', '2026-01-03']],
    ['FREQ=DAILY;UNTIL=20260103', ['2026-01-02', '2026-01-03']],
    ['FREQ=DAILY;UNTIL=20260103T120000Z', ['2026-01-02']],
    ['FREQ=WEEKLY;BYDAY=SU', ['2026-01-02', '2026-01-04']], // the first one always counts
    ['not a rule', ['2026-01-02']],
  ])('expands %s', (recurrence, dates) => {
    expect(
      starts(
        timeoff({ recurrence }),
        '2026-01-01T00:00:00Z',
        '2026-01-05T00:00:00Z',
      ),
    ).toEqual(dates.map((date) => `${date}T14:00`));
  });

  it('repeats years later, monthly by weekday position and yearly', () => {
    expect(
      starts(
        timeoff({ recurrence: 'FREQ=MONTHLY;BYDAY=1FR' }),
        '2030-03-01T00:00:00Z',
        '2030-04-01T00:00:00Z',
      ),
    ).toEqual(['2030-03-01T14:00']);
    expect(
      starts(
        timeoff({ recurrence: 'FREQ=YEARLY' }),
        '2030-01-01T00:00:00Z',
        '2031-01-01T00:00:00Z',
      ),
    ).toEqual(['2030-01-02T14:00']);
  });

  it('skips months without the date', () => {
    expect(
      starts(
        timeoff({
          startDateTime: '2026-01-31T14:00:00.000Z',
          endDateTime: '2026-01-31T17:00:00.000Z',
          recurrence: 'FREQ=MONTHLY',
        }),
        '2026-02-01T00:00:00Z',
        '2026-05-01T00:00:00Z',
      ),
    ).toEqual(['2026-03-31T14:00']);
  });

  it('keeps the local time when the clocks change', () => {
    const entry = timeoff({
      startDateTime: '2026-03-06T19:00:00.000Z', // 2 PM in New York, before the change on 8 March
      endDateTime: '2026-03-06T22:00:00.000Z',
      timeZone: 'America/New_York',
      recurrence: 'FREQ=WEEKLY',
    });
    expect(
      expandTimeoff(entry, '2026-03-13T00:00:00Z', '2026-03-14T00:00:00Z'),
    ).toEqual([
      {
        startTime: '2026-03-13T18:00:00.000Z',
        endTime: '2026-03-13T21:00:00.000Z',
      },
    ]);
  });

  it.each([
    ['Asia/Karachi', '2025-12-31T19:00:00.000Z', '2026-01-02T19:00:00.000Z'],
    [
      'America/New_York',
      '2026-01-01T05:00:00.000Z',
      '2026-01-03T05:00:00.000Z',
    ],
  ])(
    'covers whole local days with the last included in %s',
    (timeZone, startTime, endTime) => {
      const lastDay = new Date(Date.parse(startTime) + 86_400_000);
      expect(
        expandTimeoff(
          timeoff({
            startDateTime: startTime,
            endDateTime: lastDay.toISOString(), // midnight at the start of 2 January
            allDay: true,
            timeZone,
          }),
          '2025-12-30T00:00:00Z',
          '2026-01-10T00:00:00Z',
        ),
      ).toEqual([{ startTime, endTime }]);
    },
  );

  it('finds a repeat that began the evening before the range', () => {
    expect(
      starts(
        timeoff({
          startDateTime: '2026-01-02T22:00:00.000Z',
          endDateTime: '2026-01-03T06:00:00.000Z',
          recurrence: 'FREQ=WEEKLY',
        }),
        '2026-01-10T00:00:00Z',
        '2026-01-11T00:00:00Z',
      ),
    ).toEqual(['2026-01-09T22:00']);
  });
});

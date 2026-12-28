import { expandTimeoff } from './expand.timeoff';

describe('expandTimeoff', () => {
  it('blocks only its own hours when it is part of a day', () => {
    const startDateTime = '2026-08-10T15:00:00.000Z';
    const endDateTime = '2026-08-11T10:00:00.000Z'; // runs past midnight
    expect(
      expandTimeoff({ startDateTime, endDateTime, allDay: false }, 'UTC'),
    ).toEqual({ startTime: startDateTime, endTime: endDateTime });
  });

  // An all-day time off is saved as midnight of its first and last day.
  it.each([
    ['UTC', '2026-08-10T00:00:00.000Z', '2026-08-11T00:00:00.000Z'],
    ['Asia/Karachi', '2026-08-09T19:00:00.000Z', '2026-08-10T19:00:00.000Z'],
    [
      'America/New_York',
      '2026-08-10T04:00:00.000Z',
      '2026-08-11T04:00:00.000Z',
    ],
  ])('blocks the whole of 10 August in %s', (timezone, midnight, endTime) => {
    expect(
      expandTimeoff(
        { startDateTime: midnight, endDateTime: midnight, allDay: true },
        timezone,
      ),
    ).toEqual({ startTime: midnight, endTime });
  });

  it('includes the last day of a longer all-day time off', () => {
    expect(
      expandTimeoff(
        {
          startDateTime: '2026-08-10T00:00:00.000Z',
          endDateTime: '2026-08-12T00:00:00.000Z',
          allDay: true,
        },
        'UTC',
      ).endTime,
    ).toBe('2026-08-13T00:00:00.000Z');
  });
});

import type { Business } from '@pikslots/domain';
import {
  emailFormatOf,
  formatEmailDate,
  formatEmailDateTime,
  formatEmailDateTimeRange,
  formatEmailMoney,
  formatEmailTime,
  formatEmailTimeRange,
} from './email.format';
import type { EmailFormat } from './email.format';

const NEW_YORK: EmailFormat = {
  timeZone: 'America/New_York',
  locale: 'en-US',
  timeFormat: '12 hours',
};

// 20:00–20:30 UTC is 3:00–3:30 PM in New York in December
const RANGE = {
  bookingStartTime: '2026-12-29T20:00:00.000Z',
  bookingEndTime: '2026-12-29T20:30:00.000Z',
};

function business(settings: {
  appLanguage: string;
  bookingPageLanguage: string;
  timeFormat: '12 hours' | '24 hours';
}): Business {
  return {
    locationDetails: {
      timeZone: 'Europe/Moscow',
      language: settings.appLanguage,
    },
    bookingCustomization: {
      language: settings.bookingPageLanguage,
      timeFormat: settings.timeFormat,
    },
  } as unknown as Business;
}

describe('emailFormatOf', () => {
  const mixed = business({
    appLanguage: 'en',
    bookingPageLanguage: 'ru',
    timeFormat: '24 hours',
  });

  it("writes to customers in the booking page's language", () => {
    expect(emailFormatOf(mixed, 'customer')).toEqual({
      timeZone: 'Europe/Moscow',
      locale: 'ru',
      timeFormat: '24 hours',
    });
  });

  it("writes to the team in the app's language", () => {
    expect(emailFormatOf(mixed, 'team').locale).toBe('en-US');
  });

  it.each(['', 'not a language'])(
    'falls back to English for the language %j',
    (language) => {
      const format = emailFormatOf(
        business({
          appLanguage: language,
          bookingPageLanguage: language,
          timeFormat: '12 hours',
        }),
        'customer',
      );
      expect(format.locale).toBe('en-US');
    },
  );
});

describe('dates and times', () => {
  it('writes the date in words', () => {
    expect(formatEmailDate(RANGE.bookingStartTime, NEW_YORK)).toBe(
      'December 29, 2026',
    );
  });

  it("uses the business's date when it differs from the UTC date", () => {
    expect(formatEmailDate('2026-12-30T03:00:00.000Z', NEW_YORK)).toBe(
      'December 29, 2026',
    );
  });

  it('follows the 12-hour or 24-hour setting', () => {
    expect(formatEmailTime(RANGE.bookingStartTime, NEW_YORK)).toBe('3:00 PM');
    expect(
      formatEmailTime(RANGE.bookingStartTime, {
        ...NEW_YORK,
        timeFormat: '24 hours',
      }),
    ).toBe('15:00');
  });

  it('names the time zone after a time range', () => {
    expect(formatEmailTimeRange(RANGE, NEW_YORK)).toBe(
      '3:00 PM – 3:30 PM (EST)',
    );
  });

  it('names the zone in force on the day, so summer time reads EDT', () => {
    expect(
      formatEmailTimeRange(
        {
          bookingStartTime: '2026-06-16T14:00:00.000Z',
          bookingEndTime: '2026-06-16T14:30:00.000Z',
        },
        NEW_YORK,
      ),
    ).toBe('10:00 AM – 10:30 AM (EDT)');
  });

  it('writes the date once, before the range', () => {
    expect(formatEmailDateTimeRange(RANGE, NEW_YORK)).toBe(
      'December 29, 2026, 3:00 PM – 3:30 PM (EST)',
    );
  });

  it('writes a single moment with its zone', () => {
    expect(formatEmailDateTime(RANGE.bookingStartTime, NEW_YORK)).toBe(
      'December 29, 2026, 3:00 PM (EST)',
    );
  });

  it("writes the date in the business's language", () => {
    expect(
      formatEmailDateTimeRange(RANGE, {
        timeZone: 'Europe/Moscow',
        locale: 'ru',
        timeFormat: '24 hours',
      }),
    ).toBe('29 декабря 2026 г., 23:00 – 23:30 (GMT+3)');
  });
});

describe('formatEmailMoney', () => {
  it('writes money the way the app does', () => {
    expect(formatEmailMoney(30, 'USD', 'en-US')).toBe('$30.00');
    expect(formatEmailMoney('1500.00', 'USD', 'en-US')).toBe('$1,500.00');
  });

  it("uses the currency's sign rather than its code", () => {
    expect(formatEmailMoney(800, 'RUB', 'en-US')).toBe('₽800.00');
  });

  it("follows the locale's own way of writing a currency", () => {
    // the locale puts a no-break space before the sign
    expect(formatEmailMoney(1500, 'RUB', 'ru').replace(/\s/g, ' ')).toBe(
      '1 500,00 ₽',
    );
  });

  it("writes the code after the amount for a currency Intl doesn't know", () => {
    expect(formatEmailMoney('30.00', 'not-a-currency', 'en-US')).toBe(
      '30.00 not-a-currency',
    );
  });
});

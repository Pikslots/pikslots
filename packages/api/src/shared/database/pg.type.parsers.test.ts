import { types } from 'pg';
import { PG_TYPE_PARSERS } from './pg.type.parsers';

const parserFor = (oid: number) =>
  PG_TYPE_PARSERS.getTypeParser(oid, 'text') as (value: string) => unknown;

describe('PG_TYPE_PARSERS', () => {
  it('reads a date column as the plain date, without a time or time zone', () => {
    const parse = parserFor(types.builtins.DATE);
    expect(parse('2026-12-23')).toBe('2026-12-23');
  });

  it('still reads a timestamptz column as a Date', () => {
    const parse = parserFor(types.builtins.TIMESTAMPTZ);
    expect(parse('2026-12-23 04:00:00+00')).toEqual(
      new Date('2026-12-23T04:00:00.000Z'),
    );
  });
});

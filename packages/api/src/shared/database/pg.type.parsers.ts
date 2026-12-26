import { types } from 'pg';
import type { CustomTypesConfig } from 'pg';

type Parser = (value: string) => unknown;

/**
 * Reads `date` columns as the plain `yyyy-MM-dd` text Postgres sends. By
 * default `pg` turns them into a Date at midnight in the server's time zone,
 * which is the previous day in UTC when the server is ahead of UTC.
 * Every other type keeps its default parser.
 */
export const PG_TYPE_PARSERS: CustomTypesConfig = {
  getTypeParser: (oid: number, format?: 'text' | 'binary'): Parser =>
    oid === Number(types.builtins.DATE)
      ? (value) => value
      : (types.getTypeParser(oid, format) as Parser),
};

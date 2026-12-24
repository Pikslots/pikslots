import type { InfrastructureError } from '@pikslots/domain';

export const infrastructure = (
  message: string,
  cause: unknown,
): InfrastructureError => ({
  kind: 'infrastructure',
  message,
  timestamp: new Date(),
  cause,
});

/** Postgres unique_violation. */
export function isUniqueViolation(cause: unknown): boolean {
  return (
    typeof cause === 'object' &&
    cause !== null &&
    (cause as { code?: unknown }).code === '23505'
  );
}

/**
 * Where a page stopped: the last row's createdAt and id, newest first. Sent
 * to the client as opaque base64url text.
 */
export interface PageCursor {
  createdAt: Date;
  id: string;
}

export function encodeCursor(cursor: PageCursor): string {
  return Buffer.from(
    JSON.stringify({ c: cursor.createdAt.toISOString(), i: cursor.id }),
  ).toString('base64url');
}

/** Null for anything that isn't a cursor this API made: the list starts over. */
export function decodeCursor(
  value: string | null | undefined,
): PageCursor | null {
  if (!value) return null;
  try {
    const parsed: unknown = JSON.parse(
      Buffer.from(value, 'base64url').toString('utf8'),
    );
    if (typeof parsed !== 'object' || parsed === null) return null;
    const { c, i } = parsed as { c?: unknown; i?: unknown };
    if (typeof c !== 'string' || typeof i !== 'string') return null;
    const createdAt = new Date(c);
    if (Number.isNaN(createdAt.getTime())) return null;
    return { createdAt, id: i };
  } catch {
    return null;
  }
}

import { Review } from '@pikslots/domain';
import type { UnauthorizedError } from '@pikslots/domain';
import type { SecurityContext } from '../../../shared/security/context/security.context';

/** Whether the caller may publish, hide, reply to or request this business's reviews. */
export function canManageReviews(
  securityContext: SecurityContext,
  businessId: string,
): boolean {
  return Review.canManage(
    securityContext.role,
    securityContext.businessId === businessId,
  );
}

export const CANNOT_MANAGE_REVIEWS = (): UnauthorizedError => ({
  kind: 'unauthorized',
  message: "You can't manage this business's reviews",
  timestamp: new Date(),
});

export const CANNOT_VIEW_REVIEWS = (): UnauthorizedError => ({
  kind: 'unauthorized',
  message: "You can't see this business's reviews",
  timestamp: new Date(),
});

export const REVIEW_NOT_FOUND = (id: string) =>
  ({
    kind: 'review_not_found',
    by: 'id',
    value: id,
    message: `Review not found for id: ${id}`,
    timestamp: new Date(),
  }) as const;

/** Clamps a requested page size to 1–max, `fallback` when none was given. */
export function pageLimit(
  limit: number | undefined,
  fallback: number,
  max: number,
): number {
  if (limit === undefined || !Number.isFinite(limit)) return fallback;
  return Math.min(Math.max(Math.trunc(limit), 1), max);
}

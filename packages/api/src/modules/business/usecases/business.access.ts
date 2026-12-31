import { Business } from '@pikslots/domain';
import type { UnauthorizedError } from '@pikslots/domain';
import type { SecurityContext } from '../../../shared/security/context/security.context';

/**
 * Whether the caller may change this business's settings. The business id comes
 * from the request, so it is compared with the caller's own business from their
 * session: only the Platform Owner may act on another business.
 */
export function canUpdateBusinessSettings(
  securityContext: SecurityContext,
  businessId: string,
): boolean {
  return Business.canUpdateSettings(
    securityContext.role,
    securityContext.businessId === businessId,
  );
}

/** Whether the caller may read this business's settings. */
export function canViewBusiness(
  securityContext: SecurityContext,
  businessId: string,
): boolean {
  return Business.canView(
    securityContext.role,
    securityContext.businessId === businessId,
  );
}

export const CANNOT_UPDATE_BUSINESS = (): UnauthorizedError => ({
  kind: 'unauthorized',
  message: "You can't change this business's settings",
  timestamp: new Date(),
});

import type { SecurityContext } from './security.context';

/**
 * Which business a caller may read records of when a lookup is keyed by a
 * record id (a service, a group, a user) rather than by a business id.
 * The lookup filters on `businessId`, so a record of another business reads
 * the same as one that does not exist.
 */
export interface ReadScope {
  canRead: boolean; // false for a caller with no business, who can read nothing
  businessId: string | null; // null means any business (Platform Owner only)
}

export function readScopeOf(securityContext: SecurityContext): ReadScope {
  if (securityContext.role === 'Platform Owner')
    return { canRead: true, businessId: null };

  if (securityContext.role === 'No Access' || !securityContext.businessId)
    return { canRead: false, businessId: null };

  return { canRead: true, businessId: securityContext.businessId };
}

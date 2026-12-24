import type { UserRole } from '../user/types';

/**
 * Who may see or change a business's payments (providers, settings and
 * transactions): the Business Owner and Admins of that business, and the
 * Platform Owner.
 */
export function isPaymentManager(callerRole: UserRole, isPartOfSameBusiness: boolean): boolean {
  if (callerRole === 'Platform Owner') return true;
  return (callerRole === 'Business Owner' || callerRole === 'Admin') && isPartOfSameBusiness;
}

import { isPaymentManager } from '@pikslots/domain';
import type { UnauthorizedError, ValidationError } from '@pikslots/domain';
import type { SecurityContext } from '../../../shared/security/context/security.context';

/** Whether the caller may see or change this business's payments: Business Owner, Admin, Platform Owner. */
export function canManagePayments(
  securityContext: SecurityContext,
  businessId: string,
): boolean {
  return isPaymentManager(
    securityContext.role,
    securityContext.businessId === businessId,
  );
}

export const CANNOT_MANAGE_PAYMENTS = (): UnauthorizedError => ({
  kind: 'unauthorized',
  message: "You can't manage this business's payments",
  timestamp: new Date(),
});

export const validation = (message: string): ValidationError => ({
  kind: 'validation',
  message,
  timestamp: new Date(),
});

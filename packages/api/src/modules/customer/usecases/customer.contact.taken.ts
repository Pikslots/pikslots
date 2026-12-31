import { err, normalizeCustomerEmail, ok } from '@pikslots/domain';
import type {
  CustomerAlreadyExistsError,
  CustomerRepository,
  InfrastructureError,
  Result,
} from '@pikslots/domain';

/**
 * Refuses an email or primary phone that another customer of the business
 * already has, when a team member adds or edits a customer by hand. The
 * database no longer forbids it, because the booking page may give two
 * customers the same email or phone; a null value is not checked.
 */
export async function checkCustomerContactFree(
  customerRepository: CustomerRepository,
  businessId: string,
  contact: { email: string | null; primaryPhone: string | null },
  excludeCustomerId?: string,
): Promise<Result<void, CustomerAlreadyExistsError | InfrastructureError>> {
  const email = normalizeCustomerEmail(contact.email);
  const primaryPhone = contact.primaryPhone;
  if (!email && !primaryPhone) return ok(undefined);

  const conflicts = await customerRepository.findContactConflicts(
    businessId,
    {
      emails: email ? [email] : [],
      additionalEmails: [],
      primaryPhones: primaryPhone ? [primaryPhone] : [],
      additionalPhones: [],
    },
    excludeCustomerId,
  );
  if (!conflicts.ok) return err(conflicts.error);

  const field =
    conflicts.value.emails.length > 0
      ? 'email'
      : conflicts.value.primaryPhones.length > 0
        ? 'phone'
        : null;
  if (!field) return ok(undefined);

  return err({
    kind: 'customer_already_exists',
    message: `A customer with this ${field} already exists for this business`,
    timestamp: new Date(),
    email: email ?? '',
    businessId,
  });
}

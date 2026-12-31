import { Customer, err, normalizeCustomerEmail, ok } from '@pikslots/domain';
import type {
  CustomerAlreadyExistsError,
  CustomerNotFoundError,
  CustomerRepository,
  InfrastructureError,
  PublicBookingContactInput,
  Result,
} from '@pikslots/domain';
import { v7 as uuidv7 } from 'uuid';

const EMPTY_SOCIAL_LINKS = {
  Website: '',
  Instagram: '',
  Facebook: '',
  Tiktok: '',
  X: '',
  Youtube: '',
  LinkedIn: '',
} as const;

/**
 * The customer behind a public booking. A visitor is a returning customer only
 * when both their email and their phone are those of an existing customer of
 * the business; the name they typed plays no part and the customer's saved
 * name stays. Anything else makes a new customer, so a booking is never
 * refused over contact details, and a family member who shares a phone or an
 * email gets a record of their own. Shared by service and class bookings.
 */
export async function findOrCreatePublicCustomer(
  customerRepository: CustomerRepository,
  businessId: string,
  contact: PublicBookingContactInput,
): Promise<
  Result<
    Customer,
    CustomerAlreadyExistsError | CustomerNotFoundError | InfrastructureError
  >
> {
  const email = normalizeCustomerEmail(contact.email);
  const phone = contact.phone?.trim() || null;

  const existing = await customerRepository.findByEmailAndPhone(
    businessId,
    email,
    phone,
  );

  if (!existing.ok) return err(existing.error);
  if (existing.value) return ok(existing.value);

  const id = uuidv7();
  const customer = Customer.create({
    id,
    name: {
      firstName: contact.firstName.trim(),
      lastName: contact.lastName.trim(),
    },
    email,
    additionalEmail: null,
    primaryPhone: phone,
    additionalPhone: null,
    company: null,
    country: null,
    address: contact.address?.trim() || null,
    city: null,
    state: null,
    zipCode: null,
    notes: null,
    customerSocialLinks: { ...EMPTY_SOCIAL_LINKS },
    // Custom field answers are saved on the booking, not the customer.
    additionalFields: null,
    profileImageUrl: null,
    businessId,
    createdBy: id,
  });

  const saved = await customerRepository.save(customer);
  if (!saved.ok) return err(saved.error);
  return ok(customer);
}

import type { Business, CustomContactField } from '@pikslots/domain';

/** The same business with only its custom contact fields replaced. For tests. */
export function withCustomContactFields(
  business: Business,
  customFields: CustomContactField[],
): Business {
  const contact = business.bookingContactFields;
  return business.updateBookingSetup({
    ...business.bookingSetup,
    nameEnabled: contact.name.enabled,
    nameRequired: contact.name.required,
    emailEnabled: contact.email.enabled,
    emailRequired: contact.email.required,
    phoneEnabled: contact.phone.enabled,
    phoneRequired: contact.phone.required,
    addressEnabled: contact.address.enabled,
    addressRequired: contact.address.required,
    customFields,
    updatedBy: 'test',
  });
}

/**
 * The same business with its reschedule/cancel switches and cancellation
 * policy replaced. For tests of the "Manage booking" link.
 */
export function withCustomerManageBookingSettings(
  business: Business,
  settings: {
    allowRescheduling: boolean;
    allowCancellations: boolean;
    cancellationPolicy: Business['bookingPolicies']['cancellationPolicy'];
  },
): Business {
  const contact = business.bookingContactFields;
  return business
    .updateBookingSetup({
      ...business.bookingSetup,
      allowRescheduling: settings.allowRescheduling,
      allowCancellations: settings.allowCancellations,
      nameEnabled: contact.name.enabled,
      nameRequired: contact.name.required,
      emailEnabled: contact.email.enabled,
      emailRequired: contact.email.required,
      phoneEnabled: contact.phone.enabled,
      phoneRequired: contact.phone.required,
      addressEnabled: contact.address.enabled,
      addressRequired: contact.address.required,
      customFields: contact.customFields,
      updatedBy: 'test',
    })
    .updateBookingPolicies({
      ...business.bookingPolicies,
      cancellationPolicy: settings.cancellationPolicy,
      updatedBy: 'test',
    });
}

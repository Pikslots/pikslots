import z from 'zod';
import { m } from '$lib/paraglide/messages';
import { isEmptyOrPhoneNumber } from '@pikslots/shared';

export const AddCustomerSchema = z.object({
	firstName: z.string().regex(/\S/, { error: () => m.customers_validation_first_name() }), // not empty, nor only spaces
	lastName: z.string(),
	countryCode: z.string(),
	phone: z.string().refine(isEmptyOrPhoneNumber, { error: () => m.customers_validation_phone() }),
	email: z
		.string()
		.email({ error: () => m.customers_validation_email() })
		.or(z.literal('')),
	company: z.string(),
	country: z.string(),
	address: z.string(),
	city: z.string(),
	state: z.string(),
	zipCode: z.string(),
	additionalPhone: z
		.string()
		.refine(isEmptyOrPhoneNumber, { error: () => m.customers_validation_phone() }),
	additionalEmail: z
		.string()
		.email({ error: () => m.customers_validation_email() })
		.or(z.literal('')),
	website: z.string(),
	instagram: z.string(),
	facebook: z.string(),
	x: z.string(),
	youtube: z.string(),
	linkedin: z.string()
});

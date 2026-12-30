import { z } from 'zod';
import type { BusinessIndustry } from '@pikslots/shared';
import { SUPPORTED_LANGUAGES, isTooSimplePassword } from '@pikslots/shared';
import { phoneDigits } from '$lib/phone';
import { m } from '$lib/paraglide/messages';

export const ownerSchema = z.object({
	username: z
		.string()
		.min(3, { error: () => m.onboarding_username_min() })
		.max(30, { error: () => m.onboarding_username_max() })
		.regex(/^[a-zA-Z0-9_]+$/, { error: () => m.onboarding_username_invalid() }),
	password: z
		.string()
		.min(8, { error: () => m.auth_password_min() })
		.max(100, { error: () => m.onboarding_password_max() })
		.refine((value) => !isTooSimplePassword(value), {
			error: () => m.auth_password_too_simple()
		}),
	first_name: z
		.string()
		.min(1, { error: () => m.onboarding_first_name_required() })
		.max(50),
	last_name: z
		.string()
		.min(1, { error: () => m.onboarding_last_name_required() })
		.max(50),
	email: z.string().email({ error: () => m.auth_email_invalid() }),
	phone_country_code: z.string(),
	// The number without its calling code. Optional, so an empty field passes.
	phone: z
		.string()
		.transform(phoneDigits)
		.pipe(
			z.union([
				z.literal(''),
				z
					.string()
					.regex(/^\d+$/, { error: () => m.onboarding_phone_invalid() })
					.min(6, { error: () => m.onboarding_phone_min() })
					.max(14, { error: () => m.onboarding_phone_max() })
			])
		)
});

export type OwnerFormValues = z.infer<typeof ownerSchema>;

const BUSINESS_INDUSTRIES = [
	'salon_and_beauty',
	'health_and_wellness',
	'fitness',
	'medical',
	'education',
	'legal',
	'financial',
	'hospitality',
	'retail',
	'other'
] as const satisfies readonly BusinessIndustry[];

export const businessSchema = z.object({
	name: z
		.string()
		.min(1, { error: () => m.new_business_name_required() })
		.max(100),
	slug: z
		.string()
		.min(3, { error: () => m.onboarding_slug_min() })
		.max(50, { error: () => m.onboarding_slug_max() })
		.regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, { error: () => m.onboarding_slug_invalid() }),
	industry: z.enum(BUSINESS_INDUSTRIES, { error: () => m.new_business_industry_required() }),
	default_time_zone: z.string().min(1, { error: () => m.timezone_required() }),
	language: z.enum(SUPPORTED_LANGUAGES)
});

export type BusinessFormValues = z.infer<typeof businessSchema>;

// Owner and business field names don't overlap, so both shapes merge into one flat form
export const onboardingSchema = ownerSchema.extend(businessSchema.shape);

export type OnboardingFormValues = z.infer<typeof onboardingSchema>;

export const loginSchema = z.object({
	identifier: z.string().min(1, { error: () => m.onboarding_login_identifier_required() }),
	password: z.string().min(1, { error: () => m.onboarding_login_password_required() })
});

export type LoginFormValues = z.infer<typeof loginSchema>;

// Labels are getters so they are translated when read, not when this module is imported
export const industries: { value: BusinessIndustry; label: string }[] = [
	{
		value: 'salon_and_beauty',
		get label() {
			return m.industry_salon_and_beauty();
		}
	},
	{
		value: 'health_and_wellness',
		get label() {
			return m.industry_health_and_wellness();
		}
	},
	{
		value: 'fitness',
		get label() {
			return m.industry_fitness();
		}
	},
	{
		value: 'medical',
		get label() {
			return m.industry_medical();
		}
	},
	{
		value: 'education',
		get label() {
			return m.industry_education();
		}
	},
	{
		value: 'legal',
		get label() {
			return m.industry_legal();
		}
	},
	{
		value: 'financial',
		get label() {
			return m.industry_financial();
		}
	},
	{
		value: 'hospitality',
		get label() {
			return m.industry_hospitality();
		}
	},
	{
		value: 'retail',
		get label() {
			return m.industry_retail();
		}
	},
	{
		value: 'other',
		get label() {
			return m.industry_other();
		}
	}
];

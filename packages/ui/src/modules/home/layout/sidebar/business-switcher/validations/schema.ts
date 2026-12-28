import { SUPPORTED_LANGUAGES } from '@pikslots/shared';
import z from 'zod';
import { m } from '$lib/paraglide/messages';
import { isValidTimezone } from '$lib/timezone';

const INDUSTRIES = [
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
] as const;

export const CreateBusinessFormSchema = z.object({
	businessName: z.string().min(1, { error: () => m.new_business_name_required() }),
	slug: z
		.string()
		.min(1, { error: () => m.new_business_slug_required() })
		.regex(/^[a-z0-9-]+$/, { error: () => m.new_business_slug_invalid() }),
	industry: z.enum(INDUSTRIES, { error: () => m.new_business_industry_required() }),
	defaultTimeZone: z.string().refine(isValidTimezone, { error: () => m.timezone_required() }),
	language: z.enum(SUPPORTED_LANGUAGES)
});

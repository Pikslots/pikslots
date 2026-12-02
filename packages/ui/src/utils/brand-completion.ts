import type { BrandAppearanceDetails, BusinessResponse } from '@pikslots/shared';

/** Mirrors the defaults the backend assigns when a business is created (business.entity.ts). */
const DEFAULT_APPEARANCE: Omit<BrandAppearanceDetails, 'gallaryPhotosUrls'> = {
	brandColor: '#111111',
	brandButtonShape: 'rounded',
	theme: 'system'
};

export type BrandSection =
	| 'brandDetails'
	| 'appearance'
	| 'location'
	| 'contact'
	| 'businessHours'
	| 'links';

export interface SectionCompletion {
	/** 0 - 100, rounded to the nearest integer */
	percentage: number;
	completed: number;
	total: number;
	steps: Record<string, boolean>;
}

export interface BrandCompletion {
	/** 0 - 100, every section carries equal weight */
	percentage: number;
	sections: Record<BrandSection, SectionCompletion>;
}

const filled = (value: string | null | undefined) => !!value && value.trim() !== '';

function toSection(steps: Record<string, boolean>): SectionCompletion {
	const total = Object.keys(steps).length;
	const completed = Object.values(steps).filter(Boolean).length;
	return {
		percentage: total === 0 ? 0 : Math.round((completed / total) * 100),
		completed,
		total,
		steps
	};
}

export function calculateBrandDetailsCompletion(business: BusinessResponse): SectionCompletion {
	return toSection({
		name: filled(business.name),
		industry: filled(business.industry),
		about: filled(business.about),
		brandLogo: filled(business.brandDetail.brandLogoUrl),
		bannerImage: filled(business.brandDetail.bannerImageUrl)
	});
}

/**
 * Color, shape and theme always have a value, so a step only counts as complete
 * once the owner has changed it from the backend default.
 */
export function calculateAppearanceCompletion(
	appearance: BrandAppearanceDetails
): SectionCompletion {
	return toSection({
		brandColor:
			filled(appearance.brandColor) &&
			appearance.brandColor.toLowerCase() !== DEFAULT_APPEARANCE.brandColor.toLowerCase(),
		brandButtonShape: appearance.brandButtonShape !== DEFAULT_APPEARANCE.brandButtonShape,
		theme: appearance.theme !== DEFAULT_APPEARANCE.theme,
		gallery: appearance.gallaryPhotosUrls.some(filled)
	});
}

/** Currency, time zone and language are pre-filled by the backend, so only address fields count. */
export function calculateLocationCompletion(business: BusinessResponse): SectionCompletion {
	const { address, city, state, zip, country } = business.locationDetails;
	return toSection({
		address: filled(address),
		city: filled(city),
		state: filled(state),
		zip: filled(zip),
		country: filled(country)
	});
}

export function calculateContactCompletion(business: BusinessResponse): SectionCompletion {
	const { primaryEmail, primaryPhone } = business.contactDetails;
	return toSection({
		primaryEmail: filled(primaryEmail),
		primaryPhone: filled(primaryPhone?.number)
	});
}

/** Complete when the business is open on at least one day with a valid time range. */
export function calculateBusinessHoursCompletion(business: BusinessResponse): SectionCompletion {
	return toSection({
		openDays: Object.values(business.businessHours).some(
			(day) => day.enabled && day.openTime < day.closeTime
		)
	});
}

export function calculateLinksCompletion(business: BusinessResponse): SectionCompletion {
	return toSection({
		anyLink: Object.values(business.businessLinks).some(filled)
	});
}

const EMPTY_SECTION: SectionCompletion = { percentage: 0, completed: 0, total: 0, steps: {} };

/** Overall "Your brand" completion across every brand settings menu. */
export function calculateBrandCompletion(
	business: BusinessResponse | null | undefined
): BrandCompletion {
	if (!business) {
		return {
			percentage: 0,
			sections: {
				brandDetails: EMPTY_SECTION,
				appearance: EMPTY_SECTION,
				location: EMPTY_SECTION,
				contact: EMPTY_SECTION,
				businessHours: EMPTY_SECTION,
				links: EMPTY_SECTION
			}
		};
	}

	const sections: Record<BrandSection, SectionCompletion> = {
		brandDetails: calculateBrandDetailsCompletion(business),
		appearance: calculateAppearanceCompletion(business.brandAppearanceDetails),
		location: calculateLocationCompletion(business),
		contact: calculateContactCompletion(business),
		businessHours: calculateBusinessHoursCompletion(business),
		links: calculateLinksCompletion(business)
	};

	const values = Object.values(sections);
	const ratio = values.reduce((sum, s) => sum + s.completed / s.total, 0) / values.length;

	return { percentage: Math.round(ratio * 100), sections };
}

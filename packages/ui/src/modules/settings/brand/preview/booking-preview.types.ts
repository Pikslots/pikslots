import type { BrandButtonShape, BrandTheme, BusinessIndustry } from '@pikslots/shared';
import type { BusinessModel } from '../../../api/business/models/business-model';
import { DAYS, fromHHmm, type WeekdayKey } from '$utils/working-hours';
import {
	getTimezoneLongName,
	getTodayKey
} from '../../../public-booking/utils/business-hours-status';

export type PreviewDevice = 'tablet' | 'desktop';

export type PreviewLink = { label: string; url: string };

export type PreviewDayHours = {
	key: WeekdayKey;
	label: string;
	enabled: boolean;
	/** 12h labels, e.g. "9:00 AM". */
	open: string;
	close: string;
};

export type BookingPreviewData = {
	name: string;
	slug: string;
	about: string;
	industryLabel: string;
	bannerUrl: string | null;
	logoUrl: string | null;
	brandColor: string;
	buttonShape: BrandButtonShape;
	theme: BrandTheme;
	galleryUrls: string[];
	primaryEmail: string;
	primaryPhone: string;
	locationLine: string;
	links: PreviewLink[];
	weekHours: PreviewDayHours[];
	timeZone: string;
};

export const INDUSTRY_LABELS: Record<BusinessIndustry, string> = {
	salon_and_beauty: 'Salon & Beauty',
	health_and_wellness: 'Health & Wellness',
	fitness: 'Fitness',
	medical: 'Medical',
	education: 'Education',
	legal: 'Legal',
	financial: 'Financial',
	hospitality: 'Hospitality',
	retail: 'Retail',
	other: 'Other'
};

export function formatLocationLine(parts: {
	address: string;
	city: string;
	state: string;
	zip: string;
	country: string;
}): string {
	return [parts.address, parts.city, parts.state, parts.zip, parts.country]
		.filter(Boolean)
		.join(', ');
}

export function formatPhone(countryCode: string, number: string): string {
	return number ? `${countryCode} ${number}`.trim() : '';
}

/** Today's weekday in the business timezone, falling back to the browser's day. */
export function todayKeyIn(timeZone: string): WeekdayKey {
	try {
		if (timeZone) return getTodayKey(timeZone);
	} catch {
		// invalid or unsupported timezone
	}
	return DAYS[(new Date().getDay() + 6) % 7].key;
}

export function timeZoneLabel(timeZone: string): string {
	try {
		return timeZone ? getTimezoneLongName(timeZone) : '';
	} catch {
		return timeZone;
	}
}

export function businessToPreview(business: BusinessModel | null): BookingPreviewData {
	if (!business) {
		return {
			name: '',
			slug: '',
			about: '',
			industryLabel: '',
			bannerUrl: null,
			logoUrl: null,
			brandColor: '#1a1a1a',
			buttonShape: 'pill',
			theme: 'light',
			galleryUrls: [],
			primaryEmail: '',
			primaryPhone: '',
			locationLine: '',
			links: [],
			weekHours: [],
			timeZone: ''
		};
	}

	return {
		name: business.name,
		slug: business.slug,
		about: business.about,
		industryLabel: INDUSTRY_LABELS[business.industry] ?? 'Other',
		bannerUrl: business.brandDetail.bannerImageUrl || null,
		logoUrl: business.brandDetail.brandLogoUrl || null,
		brandColor: business.brandAppearanceDetails.brandColor,
		buttonShape: business.brandAppearanceDetails.brandButtonShape,
		theme: business.brandAppearanceDetails.theme,
		galleryUrls: business.brandAppearanceDetails.gallaryPhotosUrls,
		primaryEmail: business.contactDetails.primaryEmail,
		primaryPhone: formatPhone(
			business.contactDetails.primaryPhone.countryCode,
			business.contactDetails.primaryPhone.number
		),
		locationLine: formatLocationLine(business.locationDetails),
		links: Object.entries(business.businessLinks ?? {})
			.filter(([, url]) => !!url)
			.map(([label, url]) => ({ label, url })),
		weekHours: business.businessHours
			? DAYS.map(({ key, label }) => ({
					key,
					label,
					enabled: business.businessHours[key].enabled,
					open: fromHHmm(business.businessHours[key].openTime),
					close: fromHHmm(business.businessHours[key].closeTime)
				}))
			: [],
		timeZone: business.locationDetails.timeZone
	};
}

import type { Page, Route } from '@playwright/test';
import type { PublicBookingPageDetails, Service, TeamMemberDetails } from '@pikslots/shared';

const SLUG = 'acme-studio';

const service = (id: string, title: string): Service => ({
	id,
	title,
	description: '',
	serviceAvatar: '',
	durationInMins: 60,
	bufferTimeInMins: 0,
	cost: 5000,
	isHiddenFromBookingPage: false,
	colorCode: '#0d9488'
});

const member = (
	id: string,
	firstName: string,
	lastName: string,
	serviceIds: string[] | null
): TeamMemberDetails => ({
	id,
	username: firstName.toLowerCase(),
	name: { firstName, lastName },
	avatarUrl: null,
	role: 'Standard',
	serviceIds
});

const openAllDay = { enabled: true, openTime: '00:00', closeTime: '23:59' };

/** Maya and Zoe do women's cuts, Omar only trims beards, and nobody does the massage. */
const DETAILS: PublicBookingPageDetails = {
	business: {
		id: 'business-1',
		name: 'Acme Studio',
		slug: SLUG,
		about: '',
		onlineBookingEnabled: true,
		brandDetail: { bannerImageUrl: '', brandLogoUrl: '' },
		brandApperanceDetails: {
			brandColor: '#000000',
			brandButtonShape: 'rounded',
			theme: 'light',
			gallaryPhotosUrls: []
		},
		bookingPolicies: {
			leadTime: { unit: 'minutes', value: 0 },
			scheduleWindow: { unit: 'months', value: 2 },
			cancellationPolicy: null,
			bookingPolicyText: '',
			showPolicyOnBookingPage: false
		},
		locationDetails: {
			address: '',
			city: '',
			state: '',
			zip: '',
			country: 'US',
			currency: 'USD',
			timeZone: 'UTC',
			language: 'en'
		},
		bookingSetup: {
			bookAppointmentSectionVisible: true,
			bookClassSectionVisible: false,
			aboutUsSectionVisible: false,
			ourTeamSectionVisible: true,
			servicesSectionVisible: true,
			classesSectionVisible: false,
			showFirstAvailable: false,
			skipTeamSelection: false,
			allowToBookMultipleServices: false,
			bypassTeamMemberSelection: true,
			customerLoginEnabled: false,
			customerLoginRequired: false,
			hidePikslotsBranding: false,
			accordionView: false,
			allowRescheduling: true,
			allowCancellations: true,
			showBookNewButton: true
		},
		bookingContactFields: {
			name: { enabled: true, required: true },
			email: { enabled: true, required: true },
			phone: { enabled: false, required: false },
			address: { enabled: false, required: false },
			customFields: []
		},
		bookingCustomization: {
			language: 'en',
			timeFormat: '24 hours',
			weekStartsOn: 'monday',
			showBookAnotherAppointmentButton: true,
			showServiceAndClassPrices: true,
			showServiceAndClassDuration: true,
			showBusinessHours: true,
			showLocalTime: false
		},
		bookingLabelOverrides: {
			service: '',
			class: '',
			teamMember: '',
			city: '',
			state: '',
			postalCode: '',
			termsAndConditions: { label: '', link: '', requireTermsAcceptance: false },
			redirection: { label: '', link: '' }
		},
		businessHours: {
			monday: openAllDay,
			tuesday: openAllDay,
			wednesday: openAllDay,
			thursday: openAllDay,
			friday: openAllDay,
			saturday: openAllDay,
			sunday: openAllDay
		},
		businessLinks: {
			Website: '',
			Instagram: '',
			Facebook: '',
			Tiktok: '',
			X: '',
			Youtube: '',
			LinkedIn: ''
		},
		contactDetails: {
			primaryEmail: '',
			primaryPhone: { countryCode: '', number: '' },
			additionalEmails: [],
			additionalPhones: []
		},
		analytics: { umami: { websiteId: '', scriptUrl: '' } }
	},
	services: {
		groups: [
			{
				id: 'group-1',
				name: 'Studio',
				services: [
					service('womens-cut', "Women's cut"),
					service('beard-trim', 'Beard trim'),
					service('massage', 'Massage')
				]
			}
		],
		services: []
	},
	classes: { groups: [], classes: [] },
	teamMembers: [
		member('maya', 'Maya', 'Chen', ['womens-cut']),
		member('zoe', 'Zoe', 'Park', ['womens-cut', 'beard-trim']),
		member('omar', 'Omar', 'Ali', ['beard-trim'])
	]
};

const TODAY = new Date().toISOString().slice(0, 10);

/** Answers the booking page's requests, so its flow can be tested without seeded data. */
export async function openBookingPage(page: Page, baseURL: string, path = '/') {
	const url = new URL(path, baseURL);
	url.hostname = `${SLUG}.localhost`; // the booking page is picked by subdomain

	const reply = (data: unknown) => (route: Route) =>
		route.fulfill({
			json: { data },
			headers: {
				'access-control-allow-origin': url.origin,
				'access-control-allow-credentials': 'true'
			}
		});
	await page.route(`**/public-booking-page/${SLUG}/booking-details`, reply(DETAILS));
	await page.route(
		`**/public-booking-page/${SLUG}/payment-options`,
		reply({
			enabled: false,
			requirement: 'optional',
			amountMode: 'full',
			depositType: 'percentage',
			depositValue: '0',
			currency: 'USD',
			contactRequired: false
		})
	);
	await page.route('**/users/available-dates/*', reply({ dates: [TODAY] }));
	await page.route('**/users/free-slots/**', reply([]));

	await page.goto(url.href);
}

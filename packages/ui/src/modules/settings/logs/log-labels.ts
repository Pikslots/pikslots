import { m } from '$lib/paraglide/messages';
import { getLocale } from '$lib/paraglide/runtime';

/** Display names of audit log actions. Unknown (newer) actions fall back to a readable form of the key. */
const ACTION_LABELS: Record<string, () => string> = {
	'audit.log.user.login': () => m.log_action_user_login(),
	'audit.log.user.logout': () => m.log_action_user_logout(),
	'audit.log.user.working.hours.updated': () => m.log_action_user_working_hours_updated(),
	'audit.log.user.unbanned': () => m.log_action_user_unbanned(),
	'audit.log.user.switch.business': () => m.log_action_user_switch_business(),
	'audit.log.user.profile.updated': () => m.log_action_user_profile_updated(),
	'audit.log.user.password.changed': () => m.log_action_user_password_changed(),
	'audit.log.user.password.reset': () => m.log_action_user_password_reset(),
	'audit.log.user.password.reset.requested': () => m.log_action_user_password_reset_requested(),
	'audit.log.user.notification.preferences.updated': () =>
		m.log_action_user_notification_preferences_updated(),
	'audit.log.user.invited': () => m.log_action_user_invited(),
	'audit.log.user.invite.resent': () => m.log_action_user_invite_resent(),
	'audit.log.user.invite.otp.requested': () => m.log_action_user_invite_otp_requested(),
	'audit.log.user.invite.accepted': () => m.log_action_user_invite_accepted(),
	'audit.log.user.deleted': () => m.log_action_user_deleted(),
	'audit.log.user.banned': () => m.log_action_user_banned(),
	'audit.log.timeoff.updated': () => m.log_action_timeoff_updated(),
	'audit.log.timeoff.deleted': () => m.log_action_timeoff_deleted(),
	'audit.log.timeoff.created': () => m.log_action_timeoff_created(),
	'audit.log.service.user.unassigned': () => m.log_action_service_user_unassigned(),
	'audit.log.service.user.assigned': () => m.log_action_service_user_assigned(),
	'audit.log.service.updated': () => m.log_action_service_updated(),
	'audit.log.service.deleted': () => m.log_action_service_deleted(),
	'audit.log.service.created': () => m.log_action_service_created(),
	'audit.log.customer.updated': () => m.log_action_customer_updated(),
	'audit.log.customer.deleted': () => m.log_action_customer_deleted(),
	'audit.log.customer.created': () => m.log_action_customer_created(),
	'audit.log.class.session.updated': () => m.log_action_class_session_updated(),
	'audit.log.class.session.deleted': () => m.log_action_class_session_deleted(),
	'audit.log.class.session.created': () => m.log_action_class_session_created(),
	'audit.log.class.updated': () => m.log_action_class_updated(),
	'audit.log.class.deleted': () => m.log_action_class_deleted(),
	'audit.log.class.created': () => m.log_action_class_created(),
	'audit.log.business.visibility.updated': () => m.log_action_business_visibility_updated(),
	'audit.log.business.team.notifications.updated': () =>
		m.log_action_business_team_notifications_updated(),
	'audit.log.business.registered': () => m.log_action_business_registered(),
	'audit.log.business.notification.customization.updated': () =>
		m.log_action_business_notification_customization_updated(),
	'audit.log.business.location.updated': () => m.log_action_business_location_updated(),
	'audit.log.business.links.updated': () => m.log_action_business_links_updated(),
	'audit.log.business.analytics.updated': () => m.log_action_business_analytics_updated(),
	'audit.log.business.review.settings.updated': () =>
		m.log_action_business_review_settings_updated(),
	'audit.log.review.status.updated': () => m.log_action_review_status_updated(),
	'audit.log.review.replied': () => m.log_action_review_replied(),
	'audit.log.reviews.requested': () => m.log_action_reviews_requested(),
	'audit.log.business.hours.updated': () => m.log_action_business_hours_updated(),
	'audit.log.business.general.updated': () => m.log_action_business_general_updated(),
	'audit.log.business.gallery.updated': () => m.log_action_business_gallery_updated(),
	'audit.log.business.customer.notifications.updated': () =>
		m.log_action_business_customer_notifications_updated(),
	'audit.log.business.contact.details.updated': () =>
		m.log_action_business_contact_details_updated(),
	'audit.log.business.brand.images.updated': () => m.log_action_business_brand_images_updated(),
	'audit.log.business.brand.details.updated': () => m.log_action_business_brand_details_updated(),
	'audit.log.business.booking.setup.updated': () => m.log_action_business_booking_setup_updated(),
	'audit.log.business.booking.policies.updated': () =>
		m.log_action_business_booking_policies_updated(),
	'audit.log.business.booking.customization.updated': () =>
		m.log_action_business_booking_customization_updated(),
	'audit.log.business.appearance.updated': () => m.log_action_business_appearance_updated(),
	'audit.log.booking.updated': () => m.log_action_booking_updated(),
	'audit.log.booking.deleted': () => m.log_action_booking_deleted(),
	'audit.log.booking.created': () => m.log_action_booking_created()
};

const ENTITY_LABELS: Record<string, () => string> = {
	booking: () => m.log_entity_booking(),
	'business-settings': () => m.log_entity_business_settings(),
	business: () => m.log_entity_business(),
	class: () => m.log_entity_class(),
	class_session: () => m.log_entity_class_session(),
	customer: () => m.log_entity_customer(),
	service: () => m.log_entity_service(),
	timeoff: () => m.log_entity_timeoff(),
	user: () => m.log_entity_user()
};

/** "audit.log.booking.created" -> "Booking Created" */
function humanize(action: string): string {
	return action
		.replace(/^audit\.log\./, '')
		.split('.')
		.map((part) => part.charAt(0).toUpperCase() + part.slice(1))
		.join(' ');
}

export function actionLabel(action: string): string {
	return ACTION_LABELS[action]?.() ?? humanize(action);
}

export function entityTypeLabel(type: string): string {
	return ENTITY_LABELS[type]?.() ?? type.charAt(0).toUpperCase() + type.slice(1);
}

/*
 * The API stores each entry's description as a finished English sentence. The tables below
 * mirror the sentences it writes (see the `@AuditLog` decorators and audit events in
 * packages/api) so they can be shown in the app language, keeping names, titles and ids.
 */
const FIXED_DESCRIPTIONS: Record<string, () => string> = {
	'Booking was updated': () => m.log_desc_booking_updated(),
	'Booking was cancelled': () => m.log_desc_booking_cancelled(),
	'Updated brand details': () => m.log_desc_brand_details(),
	'Updated appearance settings': () => m.log_desc_appearance(),
	'Updated location': () => m.log_desc_location(),
	'Updated general settings': () => m.log_desc_general(),
	'Updated booking policies': () => m.log_desc_booking_policies(),
	'Updated booking setup': () => m.log_desc_booking_setup(),
	'Updated booking customization': () => m.log_desc_booking_customization(),
	'Updated booking page visibility': () => m.log_desc_visibility(),
	'Updated team notifications': () => m.log_desc_team_notifications(),
	'Updated customer notifications': () => m.log_desc_customer_notifications(),
	'Updated notification customization': () => m.log_desc_notification_customization(),
	'Updated business hours': () => m.log_desc_business_hours(),
	'Updated social links': () => m.log_desc_links(),
	'Updated booking page analytics': () => m.log_desc_analytics(),
	'Updated contact details': () => m.log_desc_contact_details(),
	'Updated brand images': () => m.log_desc_brand_images(),
	'Updated gallery photos': () => m.log_desc_gallery(),
	'Notification preferences were updated': () => m.log_desc_notification_preferences(),
	'Working hours were updated': () => m.log_desc_working_hours(),
	'User was unbanned': () => m.log_desc_user_unbanned(),
	'User was deleted': () => m.log_desc_user_deleted(),
	'Invite was resent': () => m.log_desc_invite_resent(),
	'Timeoff was deleted': () => m.log_desc_timeoff_deleted(),
	'Class was deleted': () => m.log_desc_class_deleted(),
	'Class session was updated': () => m.log_desc_class_session_updated(),
	'Class session was deleted': () => m.log_desc_class_session_deleted(),
	'Service was deleted': () => m.log_desc_service_deleted(),
	'Customer was deleted': () => m.log_desc_customer_deleted(),
	'User was banned': () => m.log_desc_user_banned()
};

// More specific sentences first: the first pattern that matches wins
const DESCRIPTION_PATTERNS: [pattern: RegExp, render: (values: string[]) => string][] = [
	[/^Booking (.+) was created$/, (v) => m.log_desc_booking_created({ id: v[0] })],
	[/^Class session (.+) was created$/, (v) => m.log_desc_class_session_created({ id: v[0] })],
	[/^Business '(.+)' was registered$/, (v) => m.log_desc_business_registered({ name: v[0] })],
	[/^(.+)'s profile was updated$/, (v) => m.log_desc_profile_updated({ who: v[0] })],
	[/^(.+) was invited$/, (v) => m.log_desc_user_invited({ who: v[0] })],
	[/^User was banned: (.+)$/, (v) => m.log_desc_user_banned_reason({ reason: v[0] })],
	[/^User (.+) logged out$/, (v) => m.log_desc_user_logged_out({ id: v[0] })],
	[/^Timeoff '(.+)' was created$/, (v) => m.log_desc_timeoff_created({ title: v[0] })],
	[/^Timeoff '(.+)' was updated$/, (v) => m.log_desc_timeoff_updated({ title: v[0] })],
	[/^Class '(.+)' was created$/, (v) => m.log_desc_class_created({ title: v[0] })],
	[/^Class '(.+)' was updated$/, (v) => m.log_desc_class_updated({ title: v[0] })],
	[/^Service '(.+)' was created$/, (v) => m.log_desc_service_created({ title: v[0] })],
	[/^Service '(.+)' was updated$/, (v) => m.log_desc_service_updated({ title: v[0] })],
	[/^Customer '(.+)' was created$/, (v) => m.log_desc_customer_created({ name: v[0] })],
	[/^Customer '(.+)' was updated$/, (v) => m.log_desc_customer_updated({ name: v[0] })],
	[
		/^User '(.+)' was assigned to service '(.+)'$/,
		(v) => m.log_desc_service_user_assigned({ user: v[0], service: v[1] })
	],
	[
		/^User '(.+)' was removed from service '(.+)'$/,
		(v) => m.log_desc_service_user_unassigned({ user: v[0], service: v[1] })
	],
	[/^(.+) accepted their invite$/, (v) => m.log_desc_invite_accepted({ who: v[0] })],
	[/^(.+) logged in$/, (v) => m.log_desc_logged_in({ who: v[0] })],
	[/^(.+) logged out$/, (v) => m.log_desc_logged_out({ who: v[0] })],
	[/^(.+) requested a password reset code$/, (v) => m.log_desc_reset_code_requested({ who: v[0] })],
	[
		/^(.+) requested an invite verification code$/,
		(v) => m.log_desc_invite_code_requested({ who: v[0] })
	],
	[/^(.+) reset their password$/, (v) => m.log_desc_password_reset({ who: v[0] })]
];

/**
 * Description of a log entry in the app language. English shows the stored sentence as is;
 * so does any sentence that is not recognised (for example one added to the API later).
 */
export function describeLog(description: string): string {
	if (getLocale() === 'en') return description;
	const fixed = FIXED_DESCRIPTIONS[description];
	if (fixed) return fixed();
	for (const [pattern, render] of DESCRIPTION_PATTERNS) {
		const match = pattern.exec(description);
		if (match) return render(match.slice(1));
	}
	return description;
}

export const AUDIT_LOG_QUEUE = 'audit.log' as const;
export const BOOKING_TEAM_NOTIFICATION_QUEUE =
  'booking.team.notification' as const;
export const BOOKING_CUSTOMER_NOTIFICATION_QUEUE =
  'booking.customer.notification' as const;
export const BOOKING_REMINDER_QUEUE = 'booking.reminder' as const;
export const CUSTOMER_IMPORT_QUEUE = 'customer.import' as const;
export const REVIEW_REQUEST_QUEUE = 'review.request' as const;
export const PAYMENT_TRANSACTION_QUEUE = 'payment.transaction' as const;
export const PAYMENT_PROVIDER_QUEUE = 'payment.provider' as const;
export const USER_NOTIFICATION_QUEUE = 'user.notification' as const;
export const EMAIL_QUEUE = 'email' as const;

// Queue names live here, separate from the job names in PIKSLOT_EVENTS.
// The existing *_QUEUE string values are kept as they are so jobs already in
// Redis are still processed after a deploy.
export const PIKSLOT_QUEUES = {
  AUDIT_LOG: AUDIT_LOG_QUEUE,
  BOOKING_TEAM_NOTIFICATION: BOOKING_TEAM_NOTIFICATION_QUEUE,
  BOOKING_CUSTOMER_NOTIFICATION: BOOKING_CUSTOMER_NOTIFICATION_QUEUE,
  BOOKING_REMINDER: BOOKING_REMINDER_QUEUE,
  CUSTOMER_IMPORT: CUSTOMER_IMPORT_QUEUE,
  REVIEW_REQUEST: REVIEW_REQUEST_QUEUE,
  PAYMENT_TRANSACTION: PAYMENT_TRANSACTION_QUEUE,
  PAYMENT_PROVIDER: PAYMENT_PROVIDER_QUEUE,
  EMAIL: EMAIL_QUEUE,
  SYNC_ASSIGNMENTS: 'sync.assignments',
} as const;

export const SYNC_ASSIGNMENTS_QUEUE = PIKSLOT_QUEUES.SYNC_ASSIGNMENTS;

// The five single-purpose sync.* queues used before the merge. Their pending
// jobs are moved into SYNC_ASSIGNMENTS_QUEUE on startup.
export const LEGACY_SYNC_QUEUE_NAMES = [
  'sync.service.service.groups',
  'sync.service.group.services',
  'sync.service.to.users',
  'sync.class.class.groups',
  'sync.class.group.classes',
] as const;

export const PIKSLOT_EVENTS = {
  // juntion table many to many
  SERVICE_GROUP_ASSIGNMENT: {
    SYNC_SERVICE_SERVICE_GROUPS: 'sync.service.service.groups',
    SYNC_SERVICE_GROUP_SERVICES: 'sync.service.group.services',
  },
  SERVICE_USER_ASSIGNMENT: {
    SYNC_SERVICE_TO_USERS: 'sync.service.to.users', // (single) service --> sync --> users (multiple)
  },
  // juntion table many to many
  CLASS_GROUP_ASSIGNMENT: {
    SYNC_CLASS_CLASS_GROUPS: 'sync.class.class.groups', // (single) class --> sync --> class groups (multiple)
    SYNC_CLASS_GROUP_CLASSES: 'sync.class.group.classes', // (single) class group --> sync --> classes (multiple)
  },
  AUDIT_LOG: {
    USER_LOGIN: 'audit.log.user.login',
    USER_LOGOUT: 'audit.log.user.logout',
    USER_SWITCH_BUSINESS: 'audit.log.user.switch.business',
    USER_INVITED: 'audit.log.user.invited',
    USER_INVITE_ACCEPTED: 'audit.log.user.invite.accepted',
    USER_INVITE_OTP_REQUESTED: 'audit.log.user.invite.otp.requested',
    USER_INVITE_RESENT: 'audit.log.user.invite.resent',
    USER_PASSWORD_RESET_REQUESTED: 'audit.log.user.password.reset.requested',
    USER_PASSWORD_RESET: 'audit.log.user.password.reset',
    USER_PASSWORD_CHANGED: 'audit.log.user.password.changed',
    USER_PROFILE_UPDATED: 'audit.log.user.profile.updated',
    USER_BANNED: 'audit.log.user.banned',
    USER_UNBANNED: 'audit.log.user.unbanned',
    USER_DELETED: 'audit.log.user.deleted',
    USER_WORKING_HOURS_UPDATED: 'audit.log.user.working.hours.updated',
    USER_NOTIFICATION_PREFERENCES_UPDATED:
      'audit.log.user.notification.preferences.updated',
    USER_APPOINTMENT_REMINDERS_UPDATED:
      'audit.log.user.appointment.reminders.updated',
    BUSINESS_REGISTERED: 'audit.log.business.registered',
    BUSINESS_GENERAL_UPDATED: 'audit.log.business.general.updated',
    BUSINESS_BRAND_DETAILS_UPDATED: 'audit.log.business.brand.details.updated',
    BUSINESS_BRAND_IMAGES_UPDATED: 'audit.log.business.brand.images.updated',
    BUSINESS_APPEARANCE_UPDATED: 'audit.log.business.appearance.updated',
    BUSINESS_LOCATION_UPDATED: 'audit.log.business.location.updated',
    BUSINESS_BOOKING_POLICIES_UPDATED:
      'audit.log.business.booking.policies.updated',
    BUSINESS_BOOKING_SETUP_UPDATED: 'audit.log.business.booking.setup.updated',
    BUSINESS_BOOKING_CUSTOMIZATION_UPDATED:
      'audit.log.business.booking.customization.updated',
    BUSINESS_VISIBILITY_UPDATED: 'audit.log.business.visibility.updated',
    BUSINESS_TEAM_NOTIFICATIONS_UPDATED:
      'audit.log.business.team.notifications.updated',
    BUSINESS_CUSTOMER_NOTIFICATIONS_UPDATED:
      'audit.log.business.customer.notifications.updated',
    BUSINESS_NOTIFICATION_CUSTOMIZATION_UPDATED:
      'audit.log.business.notification.customization.updated',
    BUSINESS_HOURS_UPDATED: 'audit.log.business.hours.updated',
    BUSINESS_LINKS_UPDATED: 'audit.log.business.links.updated',
    BUSINESS_ANALYTICS_UPDATED: 'audit.log.business.analytics.updated',
    BUSINESS_REVIEW_SETTINGS_UPDATED:
      'audit.log.business.review.settings.updated',
    BUSINESS_CONTACT_DETAILS_UPDATED:
      'audit.log.business.contact.details.updated',
    BUSINESS_GALLERY_UPDATED: 'audit.log.business.gallery.updated',
    REVIEW_STATUS_UPDATED: 'audit.log.review.status.updated',
    REVIEW_REPLIED: 'audit.log.review.replied',
    REVIEWS_REQUESTED: 'audit.log.reviews.requested',
    PAYMENT_SETTINGS_UPDATED: 'audit.log.payment.settings.updated',
    PAYMENT_PROVIDER_CONNECTED: 'audit.log.payment.provider.connected',
    PAYMENT_PROVIDER_DISCONNECTED: 'audit.log.payment.provider.disconnected',
    PAYMENT_TRANSACTION_CAPTURED: 'audit.log.payment.transaction.captured',
    PAYMENT_TRANSACTION_CANCELED: 'audit.log.payment.transaction.canceled',
    PAYMENT_TRANSACTION_REFUNDED: 'audit.log.payment.transaction.refunded',
    BOOKING_CREATED: 'audit.log.booking.created',
    BOOKING_UPDATED: 'audit.log.booking.updated',
    BOOKING_DELETED: 'audit.log.booking.deleted',
    SERVICE_CREATED: 'audit.log.service.created',
    SERVICE_UPDATED: 'audit.log.service.updated',
    SERVICE_DELETED: 'audit.log.service.deleted',
    CLASS_CREATED: 'audit.log.class.created',
    CLASS_UPDATED: 'audit.log.class.updated',
    CLASS_DELETED: 'audit.log.class.deleted',
    CLASS_SESSION_CREATED: 'audit.log.class.session.created',
    CLASS_SESSION_UPDATED: 'audit.log.class.session.updated',
    CLASS_SESSION_DELETED: 'audit.log.class.session.deleted',
    CUSTOMER_CREATED: 'audit.log.customer.created',
    CUSTOMER_UPDATED: 'audit.log.customer.updated',
    CUSTOMER_DELETED: 'audit.log.customer.deleted',
    CUSTOMER_IMPORT_STARTED: 'audit.log.customer.import.started',
    CUSTOMER_IMPORT_FINISHED: 'audit.log.customer.import.finished',
    TIMEOFF_CREATED: 'audit.log.timeoff.created',
    TIMEOFF_UPDATED: 'audit.log.timeoff.updated',
    TIMEOFF_DELETED: 'audit.log.timeoff.deleted',
    SERVICE_USER_ASSIGNED: 'audit.log.service.user.assigned',
    SERVICE_USER_UNASSIGNED: 'audit.log.service.user.unassigned',
  },
} as const;

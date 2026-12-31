import {
  Business,
  DEFAULT_BUSINESS_REVIEW_SETTINGS,
  normalizeContactFields,
} from '@pikslots/domain';
import {
  domainAuditToPersistence,
  persistenceAuditToDomain,
} from '../../../shared/database/mapper/audit.fields.mapper';
import {
  BusinessTableInsert,
  BusinessTableSelect,
} from '../../../shared/database/schema/business.table';

export class BusinessPersistenceMapper {
  public persistenceToDomain(row: BusinessTableSelect): Business {
    return Business.reconstitute({
      id: row.id,
      ownerId: row.owner_id,
      slug: row.slug,
      name: row.name,
      industry: row.industry,
      about: row.about,
      appearInSearchResults: row.appear_in_search_results,
      onlineBookingEnabled: row.online_booking_enabled,
      status: row.status,
      suspendedReason: row.suspended_reason,
      brandDetail: row.brand_detail,
      brandApperanceDetails: row.brand_appearance_details,
      locationDetails: row.location_details,
      businessHours: row.business_hours,
      businessLinks: row.business_links,
      contactDetails: row.contact_details,
      analytics: row.analytics,
      reviewSettings: {
        ...DEFAULT_BUSINESS_REVIEW_SETTINGS,
        ...row.review_settings,
      },
      bookingPolicies: row.booking_policies,
      bookingSetup: row.booking_setup,
      bookingContactFields: normalizeContactFields(row.booking_contact_fields),
      bookingCustomization: row.booking_customization,
      bookingLabelOverrides: row.booking_label_overrides,
      teamNotifications: row.team_notifications,
      customerNotifications: row.customer_notifications,
      notificationCustomization: row.notification_customization,
      subscriptionPlan: row.subscription_plan,
      subscriptionStatus: row.subscription_status,
      trialEndsAt: row.trial_ends_at,
      ...persistenceAuditToDomain(row),
    });
  }

  public domainToPersistence(business: Business): BusinessTableInsert {
    return {
      id: business.id,
      owner_id: business.ownerId,
      slug: business.slug,
      name: business.name,
      industry: business.industry,
      about: business.about,
      appear_in_search_results: business.appearInSearchResults,
      online_booking_enabled: business.onlineBookingEnabled,
      status: business.status,
      suspended_reason: business.suspendedReason,
      brand_detail: business.brandDetail,
      brand_appearance_details: business.brandApperanceDetails,
      location_details: business.locationDetails,
      business_hours: business.businessHours,
      business_links: business.businessLinks,
      contact_details: business.contactDetails,
      analytics: business.analytics,
      review_settings: business.reviewSettings,
      booking_policies: business.bookingPolicies,
      booking_setup: business.bookingSetup,
      booking_contact_fields: business.bookingContactFields,
      booking_customization: business.bookingCustomization,
      booking_label_overrides: business.bookingLabelOverrides,
      team_notifications: business.teamNotifications,
      customer_notifications: business.customerNotifications,
      notification_customization: business.notificationCustomization,
      subscription_plan: business.subscriptionPlan,
      subscription_status: business.subscriptionStatus,
      trial_ends_at: business.trialEndsAt,
      ...domainAuditToPersistence(business),
    };
  }
}

import {
  BusinessDetails,
  PublicClass,
  Services,
  TeamMemberDetails,
  normalizeContactFields,
} from '@pikslots/domain';
import { ClassTableSelect } from '../../../shared/database/schema/class.table';
import { BusinessTableSelect } from '../../../shared/database/schema/business.table';
import { ServiceGroupAssignmentTableSelect } from '../../../shared/database/schema/service.group.assignment.table';
import { ServiceGroupTableSelect } from '../../../shared/database/schema/service.group.table';
import { ServiceTableSelect } from '../../../shared/database/schema/service.table';
import { ServiceUserAssignmentTableSelect } from '../../../shared/database/schema/service.user.assignment.table';
import { UserTableSelect } from '../../../shared/database/schema/user.table';

export class PublicBookingPagePresistenceMapper {
  public businessToDomain(row: BusinessTableSelect): BusinessDetails {
    return {
      id: row.id,
      name: row.name,
      about: row.about,
      slug: row.slug,
      onlineBookingEnabled: row.online_booking_enabled,
      brandDetail: row.brand_detail,
      brandApperanceDetails: row.brand_appearance_details,
      bookingContactFields: normalizeContactFields(row.booking_contact_fields),
      bookingCustomization: row.booking_customization,
      bookingLabelOverrides: row.booking_label_overrides,
      bookingPolicies: row.booking_policies,
      bookingSetup: row.booking_setup,
      businessHours: row.business_hours,
      businessLinks: row.business_links,
      locationDetails: row.location_details,
      contactDetails: row.contact_details,
      analytics: row.analytics,
    };
  }

  public serviceToDomain(row: ServiceTableSelect): Services {
    return {
      id: row.id,
      title: row.title,
      description: row.description,
      serviceAvatar: row.service_avatar,
      durationInMins: row.duration_in_mins,
      bufferTimeInMins: row.buffer_time_in_mins,
      cost: row.cost,
      isHiddenFromBookingPage: row.is_hidden_from_booking_page,
      colorCode: row.color_code,
    };
  }

  public classToDomain(row: ClassTableSelect): PublicClass {
    return {
      id: row.id,
      title: row.title,
      description: row.description,
      // classes.images is jsonb, and rows written from a raw JS array come
      // back as {} rather than [], so anything that isn't an array counts as none.
      images: Array.isArray(row.images) ? row.images : [],
      durationInMins: row.duration_in_mins,
      seats: row.seats,
      cost: row.cost,
      colorCode: row.color_code,
      isHiddenFromBookingPage: row.is_hidden_from_booking_page,
    };
  }

  public serviceGroupToDomain(row: ServiceGroupTableSelect): {
    id: string;
    name: string;
  } {
    return {
      id: row.id,
      name: row.name,
    };
  }

  public serviceGroupAssignmentToDomain(
    row: ServiceGroupAssignmentTableSelect,
  ): {
    id: string;
    serviceId: string;
    serviceGroupId: string;
  } {
    return {
      id: row.id,
      serviceId: row.service_id,
      serviceGroupId: row.service_group_id,
    };
  }

  public userToDomain(row: UserTableSelect): TeamMemberDetails {
    return {
      id: row.id,
      username: row.username,
      avatarUrl: row.avatar_url,
      name: { firstName: row.first_name, lastName: row.last_name },
      role: row.role,
      serviceIds: null,
    };
  }
  public serviceUserAssignment(row: ServiceUserAssignmentTableSelect): {
    id: string;
    userId: string;
    serviceId: string;
  } {
    return {
      id: row.id,
      userId: row.user_id,
      serviceId: row.service_id,
    };
  }
}

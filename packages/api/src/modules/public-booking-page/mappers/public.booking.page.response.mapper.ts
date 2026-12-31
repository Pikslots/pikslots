import { publicBusinessAnalytics } from '@pikslots/domain';
import type {
  PublicBookingPage,
  PublicClass,
  Services,
} from '@pikslots/domain';
import type { PikslotS3Service } from '../../../shared/s3/s3.service';
import type { Booking } from '@pikslots/domain';
import type { CustomerManageBookingChangedResponse } from '@pikslots/shared';

export class PublicBookingPageResponseMapper {
  /**
   * `umamiScriptHosts` are the hosts a tracker script may load from. A business whose
   * saved script is not on one of them gets no analytics on its page.
   */
  static async toBookingPageResponse(
    s3Service: PikslotS3Service,
    publicBookingPageData: PublicBookingPage,
    umamiScriptHosts: readonly string[],
  ): Promise<PublicBookingPage> {
    const b = publicBookingPageData.business;
    const s = publicBookingPageData.services;
    const t = publicBookingPageData.teamMembers;

    const brandDetail = {
      bannerImageUrl:
        b.brandDetail.bannerImageUrl !== ''
          ? await s3Service.getPresignedDownloadUrl(
              b.brandDetail.bannerImageUrl,
            )
          : b.brandDetail.bannerImageUrl,
      brandLogoUrl:
        b.brandDetail.brandLogoUrl !== ''
          ? await s3Service.getPresignedDownloadUrl(b.brandDetail.brandLogoUrl)
          : b.brandDetail.brandLogoUrl,
    };

    const brandApperanceDetails = {
      ...b.brandApperanceDetails,
      gallaryPhotosUrls: await Promise.all(
        b.brandApperanceDetails.gallaryPhotosUrls
          .filter((key) => key !== '')
          .map((key) => s3Service.getPresignedDownloadUrl(key)),
      ),
    };

    const signServiceAvatar = async (service: Services): Promise<Services> => {
      if (service.serviceAvatar == '') {
        return { ...service, serviceAvatar: service.serviceAvatar };
      }

      const url = await s3Service.getPresignedDownloadUrl(
        service.serviceAvatar,
      );
      return {
        ...service,
        serviceAvatar: url,
      };
    };

    const servicesWithSignedAvatars = await Promise.all(
      s.services.map(signServiceAvatar),
    );

    const groupsWithSignedAvatars = await Promise.all(
      s.groups.map(async (group) => ({
        ...group,
        services: await Promise.all(group.services.map(signServiceAvatar)),
      })),
    );

    const c = publicBookingPageData.classes;
    const signClass = (cls: PublicClass) =>
      PublicBookingPageResponseMapper.signClassImages(s3Service, cls);
    const classes = {
      groups: await Promise.all(
        c.groups.map(async (group) => ({
          ...group,
          classes: await Promise.all(group.classes.map(signClass)),
        })),
      ),
      classes: await Promise.all(c.classes.map(signClass)),
    };

    const teamMembersWithSignedAvatars = await Promise.all(
      t.map(async (member) => ({
        ...member,
        avatarUrl:
          member.avatarUrl !== null && member.avatarUrl !== ''
            ? await s3Service.getPresignedDownloadUrl(member.avatarUrl)
            : member.avatarUrl,
      })),
    );

    return {
      business: {
        ...b,
        brandDetail,
        brandApperanceDetails,
        analytics: publicBusinessAnalytics(b.analytics, umamiScriptHosts),
      },
      services: {
        groups: groupsWithSignedAvatars,
        services: servicesWithSignedAvatars,
      },
      classes,
      teamMembers: teamMembersWithSignedAvatars,
    };
  }

  /** Stored S3 keys are signed; full URLs and empty entries are left as they are. */
  static async signClassImages(
    s3Service: PikslotS3Service,
    cls: PublicClass,
  ): Promise<PublicClass> {
    const images = await Promise.all(
      cls.images
        .filter((image) => image !== '')
        .map(async (image) =>
          /^https?:\/\//.test(image)
            ? image
            : s3Service.getPresignedDownloadUrl(image),
        ),
    );
    return { ...cls, images };
  }

  /** What the customer sees after cancelling or moving a booking from their email link. */
  static toCustomerManageBookingChanged(
    booking: Booking,
    token: string | null, // the new link after a reschedule; null once cancelled
  ): CustomerManageBookingChangedResponse {
    return {
      bookingRef: booking.bookingId,
      bookingStartTime: booking.bookingStartTime,
      bookingEndTime: booking.bookingEndTime,
      token,
    };
  }
}

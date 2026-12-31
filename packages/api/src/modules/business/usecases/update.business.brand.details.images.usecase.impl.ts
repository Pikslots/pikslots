import { Inject, Injectable } from '@nestjs/common';
import {
  IBusinessRepository,
  InfrastructureError,
  Result,
  err,
  ok,
} from '@pikslots/domain';
import type {
  BusinessNotFoundError,
  UnauthorizedError,
  BusinessRepository,
  UpdateBusinessBrandDetailsImagesUseCase,
  UpdateBusinessBrandDetailsImagesCommand,
  UpdateBusinessBrandDetailsImagesResult,
} from '@pikslots/domain';
import {
  IPikslotS3Service,
  type PikslotS3Service,
} from '../../../shared/s3/s3.service';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { acceptImageKey } from '../../../shared/s3/image.key.guard';
import type { ValidationError } from '@pikslots/domain';
import {
  CANNOT_UPDATE_BUSINESS,
  canUpdateBusinessSettings,
} from './business.access';

const BUSINESS_NOT_FOUND = (id: string): BusinessNotFoundError => ({
  kind: 'business_not_found',
  by: 'id',
  value: id,
  message: `Business not found against ${id}`,
  timestamp: new Date(),
});

@Injectable()
export class UpdateBusinessBrandDetailsImagesUseCaseImpl implements UpdateBusinessBrandDetailsImagesUseCase {
  constructor(
    @Inject(IBusinessRepository)
    private readonly businessRepository: BusinessRepository,
    @Inject(IPikslotS3Service)
    private readonly s3Service: PikslotS3Service,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    command: UpdateBusinessBrandDetailsImagesCommand,
  ): Promise<
    Result<
      UpdateBusinessBrandDetailsImagesResult,
      | BusinessNotFoundError
      | UnauthorizedError
      | InfrastructureError
      | ValidationError
    >
  > {
    if (!canUpdateBusinessSettings(this.securityContext, command.businessId))
      return err(CANNOT_UPDATE_BUSINESS());

    const findResult = await this.businessRepository.findById(
      command.businessId,
    );

    if (!findResult.ok) {
      return err(findResult.error as InfrastructureError);
    }

    const business = findResult.value;
    if (!business) {
      return err(BUSINESS_NOT_FOUND(command.businessId));
    }

    const oldBannerImage = business.brandDetail.bannerImageUrl;
    const oldBrandLogo = business.brandDetail.brandLogoUrl;

    // An empty key means "leave this image as it is".
    const bannerImageKey = acceptImageKey(
      command.bannerImageKey,
      oldBannerImage,
      {
        businessId: business.id,
        purpose: 'banner_image',
        uploaderId: this.securityContext.userId,
      },
      (value) => this.s3Service.extractKeyFromUrl(value),
    );

    if (!bannerImageKey.ok) return err(bannerImageKey.error);

    const brandLogoKey = acceptImageKey(
      command.brandLogoKey,
      oldBrandLogo,
      {
        businessId: business.id,
        purpose: 'brand_logo',
        uploaderId: this.securityContext.userId,
      },
      (value) => this.s3Service.extractKeyFromUrl(value),
    );

    if (!brandLogoKey.ok) return err(brandLogoKey.error);

    const newBannerImage = bannerImageKey.value || oldBannerImage;
    const newBrandLogo = brandLogoKey.value || oldBrandLogo;

    const updated = business.updateBrandDetailImageUrls({
      brandImageUrl: newBannerImage,
      brandLogoUrl: newBrandLogo,
    });

    const updateResult = await this.businessRepository.update(updated);

    if (!updateResult.ok) {
      return err(
        updateResult.error as BusinessNotFoundError | InfrastructureError,
      );
    }

    if (
      oldBannerImage &&
      oldBannerImage !== newBannerImage &&
      oldBannerImage !== newBrandLogo
    ) {
      try {
        await this.s3Service.deleteFile(oldBannerImage);
      } catch (e) {
        // log, but don't fail the use case over a cleanup failure
        return err<InfrastructureError>({
          kind: 'infrastructure',
          message: `Failed to delete old banner image ${oldBannerImage}`,
          cause: e,
          timestamp: new Date(),
        });
      }
    }

    if (
      oldBrandLogo &&
      oldBrandLogo !== newBrandLogo &&
      oldBrandLogo !== newBannerImage
    ) {
      try {
        await this.s3Service.deleteFile(oldBrandLogo);
      } catch (e) {
        // log, but don't fail the use case over a cleanup failure
        return err<InfrastructureError>({
          kind: 'infrastructure',
          message: `Failed to delete old banner image ${oldBrandLogo}`,
          cause: e,
          timestamp: new Date(),
        });
      }
    }

    return ok({
      business: updated,
      oldBannerImageUrl: oldBannerImage,
      oldBrandLogoUrl: oldBrandLogo,
    });
  }
}

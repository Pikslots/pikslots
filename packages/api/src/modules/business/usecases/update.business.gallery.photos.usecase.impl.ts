import { Inject, Injectable } from '@nestjs/common';
import {
  Business,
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
  UpdateBusinessGalleryPhotosCommand,
  UpdateBusinessGalleryPhotosUseCase,
} from '@pikslots/domain';
import {
  IPikslotS3Service,
  type PikslotS3Service,
} from '../../../shared/s3/s3.service';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { acceptImageKeys } from '../../../shared/s3/image.key.guard';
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
export class UpdateBusinessGalleryPhotosUseCaseImpl implements UpdateBusinessGalleryPhotosUseCase {
  constructor(
    @Inject(IBusinessRepository)
    private readonly businessRepository: BusinessRepository,
    @Inject(IPikslotS3Service)
    private readonly s3Service: PikslotS3Service,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    command: UpdateBusinessGalleryPhotosCommand,
  ): Promise<
    Result<
      Business,
      | BusinessNotFoundError
      | UnauthorizedError
      | InfrastructureError
      | ValidationError
    >
  > {
    if (!canUpdateBusinessSettings(this.securityContext, command.id))
      return err(CANNOT_UPDATE_BUSINESS());

    const findResult = await this.businessRepository.findById(command.id);

    if (!findResult.ok) return err(findResult.error as InfrastructureError);

    const business = findResult.value;

    if (!business) return err(BUSINESS_NOT_FOUND(command.id));

    const oldGalleryPhotos = business.brandApperanceDetails.gallaryPhotosUrls;

    const acceptedKeys = acceptImageKeys(
      command.galleryPhotosKeys,
      oldGalleryPhotos,
      {
        businessId: business.id,
        purpose: 'gallery_photo',
        uploaderId: this.securityContext.userId,
      },
      (value) => this.s3Service.extractKeyFromUrl(value),
    );

    if (!acceptedKeys.ok) return err(acceptedKeys.error);

    const newGalleryPhotoKeys = acceptedKeys.value;

    const updated = business.updateGalleryPhotos(newGalleryPhotoKeys);

    const updateResult = await this.businessRepository.update(updated);

    if (!updateResult.ok) return err(updateResult.error as InfrastructureError);

    const keysToDelete = oldGalleryPhotos.filter(
      (key) => key !== '' && !newGalleryPhotoKeys.includes(key),
    );

    if (keysToDelete.length > 0) {
      await Promise.allSettled(
        keysToDelete.map((key) => this.s3Service.deleteFile(key)),
      );
    }

    return ok(updated);
  }
}

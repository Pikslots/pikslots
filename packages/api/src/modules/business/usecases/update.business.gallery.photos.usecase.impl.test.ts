import { Test, TestingModule } from '@nestjs/testing';
import {
  Business,
  BusinessNotFoundError,
  err,
  IBusinessRepository,
  InfrastructureError,
  UpdateBusinessGalleryPhotosCommand,
} from '@pikslots/domain';
import { BusinessRepositoryTestImpl } from '../repository/business.repository.fake.impl';
import {
  IPikslotS3Service,
  type PikslotS3Service,
} from '../../../shared/s3/s3.service';
import { UpdateBusinessGalleryPhotosUseCaseImpl } from './update.business.gallery.photos.usecase.impl';
import { BUSINESS_TEST_DATA } from '../repository/business.fake.data';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { buildImageUploadKey } from '../../../shared/s3/image.upload.key';

const OLD_PHOTO_1 = 'https://cdn.example.com/business-1/gallery-1.jpg';
const OLD_PHOTO_2 = 'https://cdn.example.com/business-1/gallery-2.jpg';

function buildCommand(
  overrides: Partial<UpdateBusinessGalleryPhotosCommand> = {},
): UpdateBusinessGalleryPhotosCommand {
  return {
    id: 'business-1',
    galleryPhotosKeys: [OLD_PHOTO_1, OLD_PHOTO_2],
    ...overrides,
  };
}

describe('UpdateBusinessGalleryPhotosUseCaseImpl', () => {
  let useCase: UpdateBusinessGalleryPhotosUseCaseImpl;
  let repository: BusinessRepositoryTestImpl;
  let securityContext: SecurityContext;
  let s3Service: jest.Mocked<PikslotS3Service>;
  let originalData: Business[];

  beforeEach(async () => {
    if (!originalData) originalData = [...BUSINESS_TEST_DATA];
    BUSINESS_TEST_DATA.length = 0;
    BUSINESS_TEST_DATA.push(...originalData);

    securityContext = {
      userId: 'user-business-owner-1',
      role: 'Business Owner',
      businessId: 'business-1',
    };

    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        UpdateBusinessGalleryPhotosUseCaseImpl,
        {
          provide: IBusinessRepository,
          useClass: BusinessRepositoryTestImpl,
        },
        { provide: SecurityContext, useValue: securityContext },
        {
          provide: IPikslotS3Service,
          useValue: {
            deleteFile: jest.fn().mockResolvedValue(undefined),
            extractKeyFromUrl: jest.fn((url: string) => url),
          },
        },
      ],
    }).compile();

    useCase = moduleRef.get(UpdateBusinessGalleryPhotosUseCaseImpl);
    repository = moduleRef.get(IBusinessRepository);
    s3Service = moduleRef.get(IPikslotS3Service);
  });

  const issuedGalleryKey = (businessId = 'business-1'): string =>
    buildImageUploadKey(
      {
        businessId,
        purpose: 'gallery_photo',
        uploaderId: securityContext.userId,
      },
      'image/png',
    ); // what the upload endpoint issues to the current caller for that business

  // Same gap as UpdateBusinessAppearanceUseCaseImpl / BrandDetails: no
  // SecurityContext dependency at all, so there is no role or ownership
  // check whatsoever on this write path.

  describe('authorization', () => {
    it.each([
      ['an Admin of another business', 'Admin', 'business-999'],
      [
        'a Business Owner of another business',
        'Business Owner',
        'business-999',
      ],
      ['an Enhanced member of the business', 'Enhanced', 'business-1'],
      ['a Standard member of the business', 'Standard', 'business-1'],
    ])(
      'refuses %s without touching the business',
      async (_, role, businessId) => {
        Object.assign(securityContext, { role, businessId });
        const findByIdSpy = jest.spyOn(repository, 'findById');
        const updateSpy = jest.spyOn(repository, 'update');

        const result = await useCase.execute(buildCommand());

        expect(result.ok).toBe(false);
        if (!result.ok) expect(result.error.kind).toBe('unauthorized');
        expect(findByIdSpy).not.toHaveBeenCalled();
        expect(updateSpy).not.toHaveBeenCalled();
      },
    );

    it.each([
      ['a Business Owner of the business', 'Business Owner', 'business-1'],
      ['an Admin of the business', 'Admin', 'business-1'],
      ['the Platform Owner', 'Platform Owner', null],
    ])('allows %s', async (_, role, businessId) => {
      Object.assign(securityContext, { role, businessId });

      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(true);
    });
  });

  describe('not found', () => {
    // Only the Platform Owner can reach a business that is not their own.
    beforeEach(() => {
      Object.assign(securityContext, {
        role: 'Platform Owner',
        businessId: null,
      });
    });

    it('returns business_not_found when the business does not exist', async () => {
      const updateSpy = jest.spyOn(repository, 'update');

      const result = await useCase.execute(
        buildCommand({ id: 'non-existent-business' }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as BusinessNotFoundError).kind).toBe(
          'business_not_found',
        );
      }
      expect(updateSpy).not.toHaveBeenCalled();
      expect(s3Service.deleteFile).not.toHaveBeenCalled();
    });
  });

  describe('repository failures', () => {
    it('propagates an InfrastructureError from findById', async () => {
      const infraError: InfrastructureError = {
        kind: 'infrastructure',
        message: 'DB unreachable',
        timestamp: new Date(),
        cause: new Error('boom'),
      };
      jest.spyOn(repository, 'findById').mockResolvedValueOnce(err(infraError));

      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toEqual(infraError);
      }
      expect(s3Service.deleteFile).not.toHaveBeenCalled();
    });

    it('propagates an InfrastructureError from update, without attempting any S3 cleanup', async () => {
      const infraError: InfrastructureError = {
        kind: 'infrastructure',
        message: 'Failed to update business',
        timestamp: new Date(),
        cause: new Error('boom'),
      };
      jest.spyOn(repository, 'update').mockResolvedValueOnce(err(infraError));

      const result = await useCase.execute(
        buildCommand({ id: 'business-1', galleryPhotosKeys: [] }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toEqual(infraError);
      }
      expect(s3Service.deleteFile).not.toHaveBeenCalled();
    });
  });

  describe('gallery diffing for S3 cleanup', () => {
    it('deletes both old photos when the new list replaces them entirely', async () => {
      const result = await useCase.execute(
        buildCommand({
          id: 'business-1',
          galleryPhotosKeys: [issuedGalleryKey(), issuedGalleryKey()],
        }),
      );

      expect(result.ok).toBe(true);
      expect(s3Service.deleteFile).toHaveBeenCalledTimes(2);
      expect(s3Service.deleteFile).toHaveBeenCalledWith(OLD_PHOTO_1);
      expect(s3Service.deleteFile).toHaveBeenCalledWith(OLD_PHOTO_2);
    });

    it('deletes nothing when photos are only added, not removed', async () => {
      const result = await useCase.execute(
        buildCommand({
          id: 'business-1',
          galleryPhotosKeys: [OLD_PHOTO_1, OLD_PHOTO_2, issuedGalleryKey()],
        }),
      );

      expect(result.ok).toBe(true);
      expect(s3Service.deleteFile).not.toHaveBeenCalled();
    });

    it('deletes only the specific photo that was removed', async () => {
      const result = await useCase.execute(
        buildCommand({ id: 'business-1', galleryPhotosKeys: [OLD_PHOTO_1] }),
      );

      expect(result.ok).toBe(true);
      expect(s3Service.deleteFile).toHaveBeenCalledTimes(1);
      expect(s3Service.deleteFile).toHaveBeenCalledWith(OLD_PHOTO_2);
    });

    it('deletes all old photos when the gallery is cleared entirely', async () => {
      const result = await useCase.execute(
        buildCommand({ id: 'business-1', galleryPhotosKeys: [] }),
      );

      expect(result.ok).toBe(true);
      expect(s3Service.deleteFile).toHaveBeenCalledTimes(2);
    });

    it('deletes nothing when the same photos are only reordered', async () => {
      const result = await useCase.execute(
        buildCommand({
          id: 'business-1',
          galleryPhotosKeys: [OLD_PHOTO_2, OLD_PHOTO_1],
        }),
      );

      expect(result.ok).toBe(true);
      expect(s3Service.deleteFile).not.toHaveBeenCalled();
    });

    it('handles simultaneous add and remove, deleting only the removed one', async () => {
      const result = await useCase.execute(
        buildCommand({
          id: 'business-1',
          galleryPhotosKeys: [
            OLD_PHOTO_1, // kept
            issuedGalleryKey(), // added
          ],
        }),
      );

      expect(result.ok).toBe(true);
      expect(s3Service.deleteFile).toHaveBeenCalledTimes(1);
      expect(s3Service.deleteFile).toHaveBeenCalledWith(OLD_PHOTO_2);
    });
  });

  describe('S3 cleanup failure tolerance', () => {
    // In contrast to UpdateBusinessBrandDetailsImagesUseCaseImpl (which
    // claims cleanup failures won't fail the use case but actually does
    // fail it), this use case genuinely tolerates cleanup failures because
    // it uses Promise.allSettled rather than propagating a rejection.
    it('still succeeds even if one of the S3 deletions rejects', async () => {
      s3Service.deleteFile.mockImplementation((key: string) =>
        key === OLD_PHOTO_1
          ? Promise.reject(new Error('S3 unreachable'))
          : Promise.resolve(),
      );

      const result = await useCase.execute(
        buildCommand({ id: 'business-1', galleryPhotosKeys: [] }),
      );

      expect(result.ok).toBe(true);
      expect(s3Service.deleteFile).toHaveBeenCalledTimes(2);
    });
  });

  describe('image key', () => {
    const expectRejected = async (photos: string[]): Promise<void> => {
      const updateSpy = jest.spyOn(repository, 'update');

      const result = await useCase.execute(
        buildCommand({ id: 'business-1', galleryPhotosKeys: photos }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.kind).toBe('validation');
      expect(updateSpy).not.toHaveBeenCalled();
      expect(s3Service.deleteFile).not.toHaveBeenCalled();

      const persisted = BUSINESS_TEST_DATA.find((b) => b.id === 'business-1');
      expect(persisted?.brandApperanceDetails.gallaryPhotosUrls).toEqual([
        OLD_PHOTO_1,
        OLD_PHOTO_2,
      ]);
    };

    it("rejects a key under another business's folder", async () => {
      await expectRejected([issuedGalleryKey('business-2')]);
    });

    it('rejects a key issued to a different uploader', async () => {
      await expectRejected([
        buildImageUploadKey(
          {
            businessId: 'business-1',
            purpose: 'gallery_photo',
            uploaderId: 'user-admin-1',
          },
          'image/png',
        ),
      ]);
    });

    it('rejects a key issued for a different purpose', async () => {
      await expectRejected([
        buildImageUploadKey(
          {
            businessId: 'business-1',
            purpose: 'brand_logo',
            uploaderId: 'user-business-owner-1',
          },
          'image/png',
        ),
      ]);
    });

    it.each([
      ['an arbitrary key', 'businesses/x/evil.png'],
      ['a made-up URL', 'https://cdn.example.com/business-1/gallery-3.jpg'],
      [
        'a file name the server did not generate',
        'businesses/business-1/images/gallery_photo/user-business-owner-1/evil.png',
      ],
      [
        'a path that climbs out of the issued folder',
        'businesses/business-1/images/gallery_photo/user-business-owner-1/../../../../business-2/logo.png',
      ],
    ])('rejects %s', async (_, key) => {
      await expectRejected([key]);
    });

    it("rejects a photo stored in another business's gallery", async () => {
      const otherBusinessPhoto =
        'https://cdn.example.com/business-2/gallery-1.jpg';
      const idx = BUSINESS_TEST_DATA.findIndex((b) => b.id === 'business-2');
      BUSINESS_TEST_DATA[idx] = BUSINESS_TEST_DATA[idx].updateGalleryPhotos([
        otherBusinessPhoto,
      ]);

      await expectRejected([otherBusinessPhoto]);
    });

    it('rejects the whole list when one key among good ones is bad', async () => {
      await expectRejected([
        OLD_PHOTO_1,
        issuedGalleryKey(),
        'businesses/x/evil.png',
        OLD_PHOTO_2,
      ]);
    });

    it('accepts keys already stored and does not delete those files', async () => {
      const updateSpy = jest.spyOn(repository, 'update');

      const result = await useCase.execute(
        buildCommand({
          id: 'business-1',
          galleryPhotosKeys: [OLD_PHOTO_1, OLD_PHOTO_2],
        }),
      );

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.brandApperanceDetails.gallaryPhotosUrls).toEqual([
          OLD_PHOTO_1,
          OLD_PHOTO_2,
        ]);
      }
      expect(updateSpy).toHaveBeenCalledTimes(1);
      expect(s3Service.deleteFile).not.toHaveBeenCalled();
    });

    it('accepts a mix of stored keys and one newly issued key', async () => {
      const issued = issuedGalleryKey();

      const result = await useCase.execute(
        buildCommand({
          id: 'business-1',
          galleryPhotosKeys: [OLD_PHOTO_1, issued, OLD_PHOTO_2],
        }),
      );

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.brandApperanceDetails.gallaryPhotosUrls).toEqual([
          OLD_PHOTO_1,
          issued,
          OLD_PHOTO_2,
        ]);
      }
      expect(s3Service.deleteFile).not.toHaveBeenCalled();
    });

    it("accepts a Platform Owner's key issued for the business being changed", async () => {
      Object.assign(securityContext, {
        userId: 'user-platform-owner-1',
        role: 'Platform Owner',
        businessId: null,
      });
      const issued = issuedGalleryKey('business-2');

      const result = await useCase.execute(
        buildCommand({ id: 'business-2', galleryPhotosKeys: [issued] }),
      );

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.brandApperanceDetails.gallaryPhotosUrls).toEqual([
          issued,
        ]);
      }
    });

    it("rejects a Platform Owner's key issued for a different business", async () => {
      Object.assign(securityContext, {
        userId: 'user-platform-owner-1',
        role: 'Platform Owner',
        businessId: null,
      });
      const updateSpy = jest.spyOn(repository, 'update');

      const result = await useCase.execute(
        buildCommand({
          id: 'business-2',
          galleryPhotosKeys: [issuedGalleryKey('business-1')],
        }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.kind).toBe('validation');
      expect(updateSpy).not.toHaveBeenCalled();
      expect(s3Service.deleteFile).not.toHaveBeenCalled();
    });
  });

  describe('successful update', () => {
    it('updates gallaryPhotosUrls and returns the updated entity', async () => {
      const newPhotos = [issuedGalleryKey(), issuedGalleryKey()];

      const result = await useCase.execute(
        buildCommand({ id: 'business-1', galleryPhotosKeys: newPhotos }),
      );

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.brandApperanceDetails.gallaryPhotosUrls).toEqual(
          newPhotos,
        );
      }
    });

    // Business.updateGalleryPhotos() does not touch updatedAt/updatedBy at
    // all, same as updateBrandDetailImageUrls -- unlike most other
    // Business.updateX methods.
    it('does not change updatedAt or updatedBy, since the entity method does not set them', async () => {
      const before = BUSINESS_TEST_DATA.find((b) => b.id === 'business-1');

      const result = await useCase.execute(
        buildCommand({ id: 'business-1', galleryPhotosKeys: [] }),
      );

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.updatedAt).toEqual(before?.updatedAt);
        expect(result.value.updatedBy).toBe(before?.updatedBy);
      }
    });

    it('preserves other brandApperanceDetails fields, like brandColor and theme', async () => {
      const before = BUSINESS_TEST_DATA.find((b) => b.id === 'business-1');

      const result = await useCase.execute(
        buildCommand({ id: 'business-1', galleryPhotosKeys: [] }),
      );

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.brandApperanceDetails.brandColor).toBe(
          before?.brandApperanceDetails.brandColor,
        );
        expect(result.value.brandApperanceDetails.theme).toBe(
          before?.brandApperanceDetails.theme,
        );
      }
    });
  });
});

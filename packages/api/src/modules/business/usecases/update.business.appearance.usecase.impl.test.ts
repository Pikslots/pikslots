import { Test, TestingModule } from '@nestjs/testing';
import {
  Business,
  BusinessNotFoundError,
  err,
  IBusinessRepository,
  InfrastructureError,
  UpdateBusinessAppearanceCommand,
} from '@pikslots/domain';
import { UpdateBusinessAppearanceUseCaseImpl } from './update.business.appearance.usecase.impl';
import { BUSINESS_TEST_DATA } from '../repository/business.fake.data';
import { BusinessRepositoryTestImpl } from '../repository/business.repository.fake.impl';
import {
  IPikslotS3Service,
  type PikslotS3Service,
} from '../../../shared/s3/s3.service';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { buildImageUploadKey } from '../../../shared/s3/image.upload.key';

const STORED_PHOTO_1 = 'https://cdn.example.com/business-1/gallery-1.jpg'; // business-1's fixture gallery
const STORED_PHOTO_2 = 'https://cdn.example.com/business-1/gallery-2.jpg';

function buildCommand(
  overrides: Partial<UpdateBusinessAppearanceCommand> = {},
): UpdateBusinessAppearanceCommand {
  return {
    id: 'business-1',
    brandColor: '#3A86FF',
    brandButtonShape: 'pill',
    theme: 'dark',
    gallaryPhotosUrls: [
      'https://cdn.example.com/business-1/new-gallery-1.jpg',
      'https://cdn.example.com/business-1/new-gallery-2.jpg',
    ],
    ...overrides,
  };
}

describe('UpdateBusinessAppearanceUseCaseImpl', () => {
  let useCase: UpdateBusinessAppearanceUseCaseImpl;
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
        UpdateBusinessAppearanceUseCaseImpl,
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

    useCase = moduleRef.get(UpdateBusinessAppearanceUseCaseImpl);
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

  const buildIssuedCommand = (
    overrides: Partial<UpdateBusinessAppearanceCommand> = {},
  ): UpdateBusinessAppearanceCommand =>
    buildCommand({
      gallaryPhotosUrls: [issuedGalleryKey(), issuedGalleryKey()],
      ...overrides,
    }); // the default command, with gallery keys the current caller was issued for business-1

  // NOTE: this use case has no SecurityContext dependency at all -- unlike
  // every other write operation in this codebase (edit customer, edit
  // class, edit service, etc.), there is no role check and no ownership
  // check whatsoever. Any caller who knows a business id can overwrite its
  // branding. This is a write path, not a read-only listing, so the
  // "missing authorization" concern here is more significant than the
  // similar gap flagged on FindAllClassesByBusinessUseCaseImpl /
  // FindAllServicesByBusinessUseCaseImpl / FindAllRegisteredBusinessesUseCaseImpl.
  // Worth confirming whether a guard is meant to sit in front of this at
  // the controller level, or whether this needs a SecurityContext +
  // Business.canEditX-style check added directly.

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

      const result = await useCase.execute(buildIssuedCommand());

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
    });

    it('treats a soft-deleted business as not found', async () => {
      const result = await useCase.execute(
        buildCommand({ id: 'business-deleted-1' }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as BusinessNotFoundError).kind).toBe(
          'business_not_found',
        );
      }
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
      const updateSpy = jest.spyOn(repository, 'update');

      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toEqual(infraError);
      }
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it('propagates an InfrastructureError from update', async () => {
      const infraError: InfrastructureError = {
        kind: 'infrastructure',
        message: 'Failed to update business',
        timestamp: new Date(),
        cause: new Error('boom'),
      };
      jest.spyOn(repository, 'update').mockResolvedValueOnce(err(infraError));

      const result = await useCase.execute(buildIssuedCommand());

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toEqual(infraError);
      }
    });

    it('propagates a BusinessNotFoundError raised by update itself', async () => {
      const notFoundError: BusinessNotFoundError = {
        kind: 'business_not_found',
        by: 'id',
        value: 'business-1',
        message: 'Business not found',
        timestamp: new Date(),
      };
      jest
        .spyOn(repository, 'update')
        .mockResolvedValueOnce(err(notFoundError));

      const result = await useCase.execute(buildIssuedCommand());

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as BusinessNotFoundError).kind).toBe(
          'business_not_found',
        );
      }
    });
  });

  describe('image key', () => {
    const expectRejected = async (photos: string[]): Promise<void> => {
      const updateSpy = jest.spyOn(repository, 'update');

      const result = await useCase.execute(
        buildCommand({ id: 'business-1', gallaryPhotosUrls: photos }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.kind).toBe('validation');
      expect(updateSpy).not.toHaveBeenCalled();
      expect(s3Service.deleteFile).not.toHaveBeenCalled();

      const persisted = BUSINESS_TEST_DATA.find((b) => b.id === 'business-1');
      expect(persisted?.brandApperanceDetails.gallaryPhotosUrls).toEqual([
        STORED_PHOTO_1,
        STORED_PHOTO_2,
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
        STORED_PHOTO_1,
        issuedGalleryKey(),
        'businesses/x/evil.png',
        STORED_PHOTO_2,
      ]);
    });

    it('accepts keys already stored and does not delete those files', async () => {
      const updateSpy = jest.spyOn(repository, 'update');

      const result = await useCase.execute(
        buildCommand({
          id: 'business-1',
          gallaryPhotosUrls: [STORED_PHOTO_1, STORED_PHOTO_2],
        }),
      );

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.brandApperanceDetails.gallaryPhotosUrls).toEqual([
          STORED_PHOTO_1,
          STORED_PHOTO_2,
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
          gallaryPhotosUrls: [STORED_PHOTO_1, issued, STORED_PHOTO_2],
        }),
      );

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.brandApperanceDetails.gallaryPhotosUrls).toEqual([
          STORED_PHOTO_1,
          issued,
          STORED_PHOTO_2,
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
        buildCommand({ id: 'business-2', gallaryPhotosUrls: [issued] }),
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
          gallaryPhotosUrls: [issuedGalleryKey('business-1')],
        }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.kind).toBe('validation');
      expect(updateSpy).not.toHaveBeenCalled();
      expect(s3Service.deleteFile).not.toHaveBeenCalled();
    });
  });

  describe('successful update', () => {
    it('updates the appearance fields and returns the updated entity', async () => {
      const updateSpy = jest.spyOn(repository, 'update');

      const command = buildCommand({
        id: 'business-1',
        brandColor: '#3A86FF',
        brandButtonShape: 'pill',
        theme: 'dark',
        gallaryPhotosUrls: [issuedGalleryKey()],
      });

      const result = await useCase.execute(command);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.brandApperanceDetails).toEqual({
          brandColor: command.brandColor,
          brandButtonShape: command.brandButtonShape,
          theme: command.theme,
          gallaryPhotosUrls: command.gallaryPhotosUrls,
        });
      }

      expect(updateSpy).toHaveBeenCalledTimes(1);
      const [savedArg] = updateSpy.mock.calls[0];
      expect(savedArg.id).toBe('business-1');
      // updatedBy is set to the business's own ownerId, since there is no
      // caller identity available to this use case.
      expect(savedArg.updatedBy).toBe(savedArg.ownerId);

      const persisted = BUSINESS_TEST_DATA.find((b) => b.id === 'business-1');
      expect(persisted?.brandApperanceDetails.brandColor).toBe(
        command.brandColor,
      );
    });

    it('preserves fields not related to appearance, like name and slug', async () => {
      const before = BUSINESS_TEST_DATA.find((b) => b.id === 'business-1');

      const result = await useCase.execute(
        buildIssuedCommand({ id: 'business-1' }),
      );

      expect(result.ok).toBe(true);
      const after = BUSINESS_TEST_DATA.find((b) => b.id === 'business-1');
      expect(after?.name).toBe(before?.name);
      expect(after?.slug).toBe(before?.slug);
      expect(after?.status).toBe(before?.status);
      expect(after?.ownerId).toBe(before?.ownerId);
    });
  });
});

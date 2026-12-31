import { Test, TestingModule } from '@nestjs/testing';
import {
  Business,
  BusinessNotFoundError,
  err,
  IBusinessRepository,
  InfrastructureError,
  UpdateBusinessBrandDetailsImagesCommand,
} from '@pikslots/domain';
import { BusinessRepositoryTestImpl } from '../repository/business.repository.fake.impl';
import {
  IPikslotS3Service,
  type PikslotS3Service,
} from '../../../shared/s3/s3.service';
import { UpdateBusinessBrandDetailsImagesUseCaseImpl } from './update.business.brand.details.images.usecase.impl';
import { BUSINESS_TEST_DATA } from '../repository/business.fake.data';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { buildImageUploadKey } from '../../../shared/s3/image.upload.key';

const OLD_BANNER = 'https://cdn.example.com/business-1/banner.jpg'; // business-1's fixture banner
const OLD_LOGO = 'https://cdn.example.com/business-1/logo.jpg'; // business-1's fixture logo

function buildCommand(
  overrides: Partial<UpdateBusinessBrandDetailsImagesCommand> = {},
): UpdateBusinessBrandDetailsImagesCommand {
  return {
    businessId: 'business-1',
    bannerImageKey: 'https://cdn.example.com/business-1/new-banner.jpg',
    brandLogoKey: 'https://cdn.example.com/business-1/new-logo.jpg',
    ...overrides,
  };
}

describe('UpdateBusinessBrandDetailsImagesUseCaseImpl', () => {
  let useCase: UpdateBusinessBrandDetailsImagesUseCaseImpl;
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
        UpdateBusinessBrandDetailsImagesUseCaseImpl,
        {
          provide: IBusinessRepository,
          useClass: BusinessRepositoryTestImpl,
        },
        { provide: SecurityContext, useValue: securityContext },
        {
          provide: IPikslotS3Service,
          useValue: {
            deleteFile: jest.fn().mockResolvedValue(undefined),
            extractKeyFromUrl: jest.fn((value: string) => value),
          },
        },
      ],
    }).compile();

    useCase = moduleRef.get(UpdateBusinessBrandDetailsImagesUseCaseImpl);
    repository = moduleRef.get(IBusinessRepository);
    s3Service = moduleRef.get(IPikslotS3Service);
  });

  const issuedKey = (
    purpose: 'banner_image' | 'brand_logo',
    businessId = 'business-1',
  ): string =>
    buildImageUploadKey(
      { businessId, purpose, uploaderId: securityContext.userId },
      'image/png',
    ); // what the upload endpoint issues to the current caller for that business

  const buildIssuedCommand = (
    overrides: Partial<UpdateBusinessBrandDetailsImagesCommand> = {},
  ): UpdateBusinessBrandDetailsImagesCommand =>
    buildCommand({
      bannerImageKey: issuedKey('banner_image'),
      brandLogoKey: issuedKey('brand_logo'),
      ...overrides,
    }); // the default command, with keys the current caller was issued for business-1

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
        buildCommand({ businessId: 'non-existent-business' }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as BusinessNotFoundError).kind).toBe(
          'business_not_found',
        );
      }
      expect(updateSpy).not.toHaveBeenCalled();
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

    it('propagates an InfrastructureError from update, without attempting S3 cleanup', async () => {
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
      expect(s3Service.deleteFile).not.toHaveBeenCalled();
    });
  });

  describe('conditional S3 cleanup', () => {
    it('deletes both old images when both new keys differ from the old ones', async () => {
      // business-1's fixture has both bannerImageUrl and brandLogoUrl set
      const command = buildIssuedCommand({ businessId: 'business-1' });

      const result = await useCase.execute(command);

      expect(result.ok).toBe(true);
      expect(s3Service.deleteFile).toHaveBeenCalledTimes(2);
      expect(s3Service.deleteFile).toHaveBeenCalledWith(OLD_BANNER);
      expect(s3Service.deleteFile).toHaveBeenCalledWith(OLD_LOGO);
    });

    it('does not delete anything when both keys are empty (no change requested)', async () => {
      const result = await useCase.execute(
        buildCommand({
          businessId: 'business-1',
          bannerImageKey: '',
          brandLogoKey: '',
        }),
      );

      expect(result.ok).toBe(true);
      expect(s3Service.deleteFile).not.toHaveBeenCalled();

      // Falls back to the existing urls when no new key was provided
      if (result.ok) {
        expect(result.value.business.brandDetail.bannerImageUrl).toBe(
          OLD_BANNER,
        );
        expect(result.value.business.brandDetail.brandLogoUrl).toBe(OLD_LOGO);
      }
    });

    it('does not delete the old banner when the new key is identical to the old one', async () => {
      const result = await useCase.execute(
        buildCommand({
          businessId: 'business-1',
          bannerImageKey: OLD_BANNER, // same as fixture
          brandLogoKey: '',
        }),
      );

      expect(result.ok).toBe(true);
      expect(s3Service.deleteFile).not.toHaveBeenCalled();
    });

    it('only deletes the banner when only the banner key changes', async () => {
      const result = await useCase.execute(
        buildCommand({
          businessId: 'business-1',
          bannerImageKey: issuedKey('banner_image'),
          brandLogoKey: '',
        }),
      );

      expect(result.ok).toBe(true);
      expect(s3Service.deleteFile).toHaveBeenCalledTimes(1);
      expect(s3Service.deleteFile).toHaveBeenCalledWith(OLD_BANNER);
    });

    it('only deletes the logo when only the logo key changes', async () => {
      const result = await useCase.execute(
        buildCommand({
          businessId: 'business-1',
          bannerImageKey: '',
          brandLogoKey: issuedKey('brand_logo'),
        }),
      );

      expect(result.ok).toBe(true);
      expect(s3Service.deleteFile).toHaveBeenCalledTimes(1);
      expect(s3Service.deleteFile).toHaveBeenCalledWith(OLD_LOGO);
    });

    it('does not attempt to delete when there was no old image to begin with', async () => {
      // business-2's fixture has empty bannerImageUrl/brandLogoUrl
      // (Business.create()'s default)
      Object.assign(securityContext, { businessId: 'business-2' });
      const result = await useCase.execute(
        buildCommand({
          businessId: 'business-2',
          bannerImageKey: issuedKey('banner_image', 'business-2'),
          brandLogoKey: issuedKey('brand_logo', 'business-2'),
        }),
      );

      expect(result.ok).toBe(true);
      expect(s3Service.deleteFile).not.toHaveBeenCalled();
    });
  });

  describe('S3 cleanup failure contradicts its own comment', () => {
    // NOTE: both catch blocks are commented "log, but don't fail the use
    // case over a cleanup failure," but the code immediately does
    // `return err(...)`, which DOES fail the use case. By this point the
    // business record has already been successfully saved via
    // businessRepository.update() -- so the caller receives a failure
    // result even though the actual mutation succeeded. This test
    // documents that real (and likely unintended) behavior.
    it('returns an InfrastructureError when S3 deletion fails, despite the business already being saved', async () => {
      s3Service.deleteFile.mockRejectedValueOnce(new Error('S3 unreachable'));
      const newBanner = issuedKey('banner_image');

      const result = await useCase.execute(
        buildCommand({
          businessId: 'business-1',
          bannerImageKey: newBanner,
          brandLogoKey: '',
        }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as InfrastructureError).kind).toBe(
          'infrastructure',
        );
      }

      // ...yet the business WAS already updated in the repository.
      const persisted = BUSINESS_TEST_DATA.find((b) => b.id === 'business-1');
      expect(persisted?.brandDetail.bannerImageUrl).toBe(newBanner);
    });
  });

  describe('image key', () => {
    const expectRejected = async (
      overrides: Partial<UpdateBusinessBrandDetailsImagesCommand>,
    ): Promise<void> => {
      const updateSpy = jest.spyOn(repository, 'update');

      const result = await useCase.execute(
        buildCommand({
          businessId: 'business-1',
          bannerImageKey: '',
          brandLogoKey: '',
          ...overrides,
        }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.kind).toBe('validation');
      expect(updateSpy).not.toHaveBeenCalled();
      expect(s3Service.deleteFile).not.toHaveBeenCalled();

      const persisted = BUSINESS_TEST_DATA.find((b) => b.id === 'business-1');
      expect(persisted?.brandDetail.bannerImageUrl).toBe(OLD_BANNER);
      expect(persisted?.brandDetail.brandLogoUrl).toBe(OLD_LOGO);
    };

    it("rejects a banner key under another business's folder", async () => {
      await expectRejected({
        bannerImageKey: issuedKey('banner_image', 'business-2'),
      });
    });

    it("rejects a logo key under another business's folder", async () => {
      await expectRejected({
        brandLogoKey: issuedKey('brand_logo', 'business-2'),
      });
    });

    it('rejects a banner key issued to a different uploader', async () => {
      await expectRejected({
        bannerImageKey: buildImageUploadKey(
          {
            businessId: 'business-1',
            purpose: 'banner_image',
            uploaderId: 'user-admin-1',
          },
          'image/png',
        ),
      });
    });

    it('rejects a logo key issued to a different uploader', async () => {
      await expectRejected({
        brandLogoKey: buildImageUploadKey(
          {
            businessId: 'business-1',
            purpose: 'brand_logo',
            uploaderId: 'user-admin-1',
          },
          'image/png',
        ),
      });
    });

    it('rejects a brand_logo key sent as the banner', async () => {
      await expectRejected({ bannerImageKey: issuedKey('brand_logo') });
    });

    it('rejects a banner_image key sent as the logo', async () => {
      await expectRejected({ brandLogoKey: issuedKey('banner_image') });
    });

    it.each([
      ['an arbitrary key', 'businesses/x/evil.png'],
      ['a made-up URL', 'https://cdn.example.com/business-1/new-banner.jpg'],
      [
        'a file name the server did not generate',
        'businesses/business-1/images/banner_image/user-business-owner-1/evil.png',
      ],
      [
        'a path that climbs out of the issued folder',
        'businesses/business-1/images/banner_image/user-business-owner-1/../../../../business-2/logo.png',
      ],
    ])('rejects %s as the banner', async (_, bannerImageKey) => {
      await expectRejected({ bannerImageKey });
    });

    it('rejects an arbitrary key as the logo', async () => {
      await expectRejected({ brandLogoKey: 'businesses/x/evil.png' });
    });

    it('rejects the whole request when the banner is good and the logo is bad', async () => {
      await expectRejected({
        bannerImageKey: issuedKey('banner_image'),
        brandLogoKey: 'businesses/x/evil.png',
      });
    });

    it('rejects the stored logo sent as the banner, and the stored banner sent as the logo', async () => {
      await expectRejected({
        bannerImageKey: OLD_LOGO,
        brandLogoKey: OLD_BANNER,
      });
    });

    it('accepts both stored keys sent back unchanged and does not delete those files', async () => {
      const updateSpy = jest.spyOn(repository, 'update');

      const result = await useCase.execute(
        buildCommand({
          businessId: 'business-1',
          bannerImageKey: OLD_BANNER,
          brandLogoKey: OLD_LOGO,
        }),
      );

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.business.brandDetail.bannerImageUrl).toBe(
          OLD_BANNER,
        );
        expect(result.value.business.brandDetail.brandLogoUrl).toBe(OLD_LOGO);
      }
      expect(updateSpy).toHaveBeenCalledTimes(1);
      expect(s3Service.deleteFile).not.toHaveBeenCalled();
    });

    it('accepts a stored logo next to a newly issued banner, deleting only the old banner', async () => {
      const newBanner = issuedKey('banner_image');

      const result = await useCase.execute(
        buildCommand({
          businessId: 'business-1',
          bannerImageKey: newBanner,
          brandLogoKey: OLD_LOGO,
        }),
      );

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.business.brandDetail.bannerImageUrl).toBe(
          newBanner,
        );
        expect(result.value.business.brandDetail.brandLogoUrl).toBe(OLD_LOGO);
      }
      expect(s3Service.deleteFile).toHaveBeenCalledTimes(1);
      expect(s3Service.deleteFile).toHaveBeenCalledWith(OLD_BANNER);
    });

    it("accepts a Platform Owner's keys issued for the business being changed", async () => {
      Object.assign(securityContext, {
        userId: 'user-platform-owner-1',
        role: 'Platform Owner',
        businessId: null,
      });
      const bannerImageKey = issuedKey('banner_image', 'business-2');
      const brandLogoKey = issuedKey('brand_logo', 'business-2');

      const result = await useCase.execute(
        buildCommand({
          businessId: 'business-2',
          bannerImageKey,
          brandLogoKey,
        }),
      );

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.business.brandDetail.bannerImageUrl).toBe(
          bannerImageKey,
        );
        expect(result.value.business.brandDetail.brandLogoUrl).toBe(
          brandLogoKey,
        );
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
          businessId: 'business-2',
          bannerImageKey: issuedKey('banner_image', 'business-1'),
          brandLogoKey: '',
        }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.kind).toBe('validation');
      expect(updateSpy).not.toHaveBeenCalled();
      expect(s3Service.deleteFile).not.toHaveBeenCalled();
    });
  });

  describe('successful update', () => {
    it('returns the updated business plus the old image urls', async () => {
      const command = buildIssuedCommand({ businessId: 'business-1' });

      const result = await useCase.execute(command);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.business.brandDetail.bannerImageUrl).toBe(
          command.bannerImageKey,
        );
        expect(result.value.business.brandDetail.brandLogoUrl).toBe(
          command.brandLogoKey,
        );
        expect(result.value.oldBannerImageUrl).toBe(OLD_BANNER);
        expect(result.value.oldBrandLogoUrl).toBe(OLD_LOGO);
      }
    });

    // Business.updateBrandDetailImageUrls() does not touch updatedAt or
    // updatedBy at all (unlike every other Business.updateX method), so
    // this mutation leaves the audit trail unchanged.
    it('does not change updatedAt or updatedBy, since the entity method does not set them', async () => {
      const before = BUSINESS_TEST_DATA.find((b) => b.id === 'business-1');

      const result = await useCase.execute(
        buildIssuedCommand({ businessId: 'business-1' }),
      );

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.business.updatedAt).toEqual(before?.updatedAt);
        expect(result.value.business.updatedBy).toBe(before?.updatedBy);
      }
    });
  });
});

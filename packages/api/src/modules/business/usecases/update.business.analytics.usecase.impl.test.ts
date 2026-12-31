import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import {
  Business,
  BusinessNotFoundError,
  err,
  IBusinessRepository,
  InfrastructureError,
  InvalidAnalyticsSettingsError,
  UpdateBusinessAnalyticsCommand,
} from '@pikslots/domain';
import { UpdateBusinessAnalyticsUseCaseImpl } from './update.business.analytics.usecase.impl';
import { BusinessRepositoryTestImpl } from '../repository/business.repository.fake.impl';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { BUSINESS_TEST_DATA } from '../repository/business.fake.data';

const WEBSITE_ID = '94db1cb1-74f4-4a40-ad6c-962362670409';
const ALLOWED_HOSTS = ['cloud.umami.is', 'analytics.example.com'];

function buildCommand(
  umami: Partial<UpdateBusinessAnalyticsCommand['analytics']['umami']> = {},
  id = 'business-1',
): UpdateBusinessAnalyticsCommand {
  return {
    id,
    analytics: { umami: { websiteId: WEBSITE_ID, scriptUrl: '', ...umami } },
  };
}

describe('UpdateBusinessAnalyticsUseCaseImpl', () => {
  let useCase: UpdateBusinessAnalyticsUseCaseImpl;
  let repository: BusinessRepositoryTestImpl;
  let securityContext: SecurityContext;
  let allowedHosts: string[];
  let originalData: Business[];

  beforeEach(async () => {
    if (!originalData) originalData = [...BUSINESS_TEST_DATA];
    BUSINESS_TEST_DATA.length = 0;
    BUSINESS_TEST_DATA.push(...originalData);
    allowedHosts = [...ALLOWED_HOSTS];

    securityContext = {
      userId: 'user-business-owner-1',
      role: 'Business Owner',
      businessId: 'business-1',
    };

    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        UpdateBusinessAnalyticsUseCaseImpl,
        { provide: IBusinessRepository, useClass: BusinessRepositoryTestImpl },
        { provide: SecurityContext, useValue: securityContext },
        {
          provide: ConfigService,
          useValue: { get: jest.fn(() => allowedHosts) },
        },
      ],
    }).compile();

    useCase = moduleRef.get(UpdateBusinessAnalyticsUseCaseImpl);
    repository = moduleRef.get(IBusinessRepository);
  });

  function expectInvalid(
    result: Awaited<ReturnType<typeof useCase.execute>>,
    field: InvalidAnalyticsSettingsError['field'],
  ) {
    expect(result.ok).toBe(false);
    if (!result.ok) {
      const error = result.error as InvalidAnalyticsSettingsError;
      expect(error.kind).toBe('invalid_analytics_settings');
      expect(error.field).toBe(field);
    }
  }

  describe('successful update', () => {
    it('saves a website ID with Umami Cloud', async () => {
      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.analytics).toEqual({
          umami: { websiteId: WEBSITE_ID, scriptUrl: '' },
        });
      }
    });

    it('saves a self-hosted script on an allowed host', async () => {
      const scriptUrl = 'https://analytics.example.com/script.js';
      const result = await useCase.execute(buildCommand({ scriptUrl }));

      expect(result.ok).toBe(true);
      if (result.ok)
        expect(result.value.analytics.umami.scriptUrl).toBe(scriptUrl);
    });

    it('trims both fields before saving', async () => {
      const result = await useCase.execute(
        buildCommand({
          websiteId: `  ${WEBSITE_ID} `,
          scriptUrl: ' https://analytics.example.com/script.js ',
        }),
      );

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.analytics.umami).toEqual({
          websiteId: WEBSITE_ID,
          scriptUrl: 'https://analytics.example.com/script.js',
        });
      }
    });

    it('turns analytics off with an empty website ID, even when no host is allowed', async () => {
      allowedHosts = [];

      const result = await useCase.execute(
        buildCommand({ websiteId: '', scriptUrl: '' }),
      );

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.analytics.umami.websiteId).toBe('');
      }
    });

    it('sets updatedBy and leaves the other settings alone', async () => {
      const before = BUSINESS_TEST_DATA.find((b) => b.id === 'business-1');
      const updateSpy = jest.spyOn(repository, 'update');

      await useCase.execute(buildCommand());

      const [saved] = updateSpy.mock.calls[0];
      expect(saved.updatedBy).toBe('user-business-owner-1');
      expect(saved.businessLinks).toEqual(before?.businessLinks);
      expect(saved.slug).toBe(before?.slug);
    });
  });

  describe('validation', () => {
    it('rejects a website ID that is not a UUID', async () => {
      const updateSpy = jest.spyOn(repository, 'update');

      const result = await useCase.execute(
        buildCommand({ websiteId: 'my-site' }),
      );

      expectInvalid(result, 'websiteId');
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it.each([
      ['a host that is not allowed', 'https://evil.example.net/script.js'],
      ['plain http', 'http://analytics.example.com/script.js'],
      ['a javascript: URL', 'javascript:alert(1)'],
    ])('rejects a script URL on %s', async (_, scriptUrl) => {
      const updateSpy = jest.spyOn(repository, 'update');

      const result = await useCase.execute(buildCommand({ scriptUrl }));

      expectInvalid(result, 'scriptUrl');
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it('names the allowed hosts in the error', async () => {
      const result = await useCase.execute(
        buildCommand({ scriptUrl: 'https://evil.example.net/script.js' }),
      );

      if (!result.ok) {
        expect(result.error.message).toContain('cloud.umami.is');
        expect(result.error.message).toContain('analytics.example.com');
      }
    });

    it('rejects Umami Cloud when the platform does not allow it', async () => {
      allowedHosts = ['analytics.example.com'];

      const result = await useCase.execute(buildCommand({ scriptUrl: '' }));

      expectInvalid(result, 'scriptUrl');
    });
  });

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
      const result = await useCase.execute(
        buildCommand({}, 'non-existent-business'),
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
    const infraError: InfrastructureError = {
      kind: 'infrastructure',
      message: 'DB unreachable',
      timestamp: new Date(),
      cause: new Error('boom'),
    };

    it('propagates an InfrastructureError from findById', async () => {
      jest.spyOn(repository, 'findById').mockResolvedValueOnce(err(infraError));

      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error).toEqual(infraError);
    });

    it('propagates an InfrastructureError from update', async () => {
      jest.spyOn(repository, 'update').mockResolvedValueOnce(err(infraError));

      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error).toEqual(infraError);
    });
  });
});

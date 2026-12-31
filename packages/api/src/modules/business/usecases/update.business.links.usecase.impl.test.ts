import { Test, TestingModule } from '@nestjs/testing';
import {
  Business,
  BusinessNotFoundError,
  err,
  IBusinessRepository,
  InfrastructureError,
  UpdateBusinessLinksCommand,
} from '@pikslots/domain';
import { UpdateBusinessLinksUseCaseImpl } from './update.business.links.usecase.impl';
import { BusinessRepositoryTestImpl } from '../repository/business.repository.fake.impl';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { BUSINESS_TEST_DATA } from '../repository/business.fake.data';

const NEW_LINKS = {
  Website: 'https://alicessalon-new.example.com',
  Facebook: 'https://facebook.com/alicessalon',
  Tiktok: '',
  X: '',
  Youtube: '',
  Instagram: 'https://instagram.com/alicessalon-new',
  LinkedIn: '',
};

function buildCommand(
  overrides: Partial<UpdateBusinessLinksCommand> = {},
): UpdateBusinessLinksCommand {
  return {
    id: 'business-1',
    businessLinks: NEW_LINKS,
    ...overrides,
  };
}

describe('UpdateBusinessLinksUseCaseImpl', () => {
  let useCase: UpdateBusinessLinksUseCaseImpl;
  let repository: BusinessRepositoryTestImpl;
  let securityContext: SecurityContext;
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
        UpdateBusinessLinksUseCaseImpl,
        {
          provide: IBusinessRepository,
          useClass: BusinessRepositoryTestImpl,
        },
        { provide: SecurityContext, useValue: securityContext },
      ],
    }).compile();

    useCase = moduleRef.get(UpdateBusinessLinksUseCaseImpl);
    repository = moduleRef.get(IBusinessRepository);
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
      const updateSpy = jest.spyOn(repository, 'update');

      const result = await useCase.execute(
        buildCommand({ id: 'non-existent-business' }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as BusinessNotFoundError).kind).toBe(
          'business_not_found',
        );
        expect((result.error as BusinessNotFoundError).value).toBe(
          'non-existent-business',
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

      const result = await useCase.execute(buildCommand());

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

      const result = await useCase.execute(buildCommand());

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect((result.error as BusinessNotFoundError).kind).toBe(
          'business_not_found',
        );
      }
    });
  });

  describe('successful update', () => {
    it('replaces businessLinks wholesale and returns the updated entity', async () => {
      const result = await useCase.execute(
        buildCommand({ id: 'business-1', businessLinks: NEW_LINKS }),
      );

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.businessLinks).toEqual(NEW_LINKS);
      }
    });

    it('allows clearing a previously-set link back to an empty string', async () => {
      // business-1's fixture has Website and Instagram set to non-empty
      // values; this command clears Website while keeping Instagram.
      const command = buildCommand({
        id: 'business-1',
        businessLinks: {
          Website: '',
          Facebook: '',
          Tiktok: '',
          X: '',
          Youtube: '',
          Instagram: 'https://instagram.com/alicessalon',
          LinkedIn: '',
        },
      });

      const result = await useCase.execute(command);

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.businessLinks.Website).toBe('');
        expect(result.value.businessLinks.Instagram).toBe(
          'https://instagram.com/alicessalon',
        );
      }
    });

    it('sets updatedBy to the calling SecurityContext userId', async () => {
      const updateSpy = jest.spyOn(repository, 'update');

      await useCase.execute(buildCommand({ id: 'business-1' }));

      const [savedArg] = updateSpy.mock.calls[0];
      expect(savedArg.updatedBy).toBe('user-business-owner-1');
    });

    it('preserves unrelated fields, like name, slug, and businessHours', async () => {
      const before = BUSINESS_TEST_DATA.find((b) => b.id === 'business-1');

      await useCase.execute(buildCommand({ id: 'business-1' }));

      const after = BUSINESS_TEST_DATA.find((b) => b.id === 'business-1');
      expect(after?.name).toBe(before?.name);
      expect(after?.slug).toBe(before?.slug);
      expect(after?.businessHours).toEqual(before?.businessHours);
    });
  });
});

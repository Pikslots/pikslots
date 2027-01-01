import { Test, TestingModule } from '@nestjs/testing';
import {
  Business,
  BusinessNotFoundError,
  err,
  IBusinessRepository,
  InfrastructureError,
  UpdateBusinessHoursCommand,
} from '@pikslots/domain';
import { UpdateBusinessHoursUseCaseImpl } from './update.business.hours.usecase.impl';
import { BusinessRepositoryTestImpl } from '../repository/business.repository.fake.impl';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { BUSINESS_TEST_DATA } from '../repository/business.fake.data';

const NEW_HOURS = {
  monday: { enabled: true, openTime: '08:00', closeTime: '18:00' },
  tuesday: { enabled: true, openTime: '08:00', closeTime: '18:00' },
  wednesday: { enabled: false, openTime: '08:00', closeTime: '18:00' },
  thursday: { enabled: true, openTime: '08:00', closeTime: '18:00' },
  friday: { enabled: true, openTime: '08:00', closeTime: '20:00' },
  saturday: { enabled: true, openTime: '10:00', closeTime: '14:00' },
  sunday: { enabled: false, openTime: '09:00', closeTime: '17:00' },
};

function buildCommand(
  overrides: Partial<UpdateBusinessHoursCommand> = {},
): UpdateBusinessHoursCommand {
  return {
    id: 'business-1',
    businessHours: NEW_HOURS,
    ...overrides,
  };
}

describe('UpdateBusinessHoursUseCaseImpl', () => {
  let useCase: UpdateBusinessHoursUseCaseImpl;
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
        UpdateBusinessHoursUseCaseImpl,
        {
          provide: IBusinessRepository,
          useClass: BusinessRepositoryTestImpl,
        },
        { provide: SecurityContext, useValue: securityContext },
      ],
    }).compile();

    useCase = moduleRef.get(UpdateBusinessHoursUseCaseImpl);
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

  describe('invalid hours', () => {
    it.each([
      [
        'a day that closes before it opens',
        { enabled: true, openTime: '17:00', closeTime: '09:00' },
      ],
      [
        'a day that opens and closes at once',
        { enabled: true, openTime: '10:00', closeTime: '10:00' },
      ],
      [
        'times that do not exist',
        { enabled: true, openTime: '25:00', closeTime: '99:99' },
      ],
    ])('refuses %s without touching the business', async (_, monday) => {
      const updateSpy = jest.spyOn(repository, 'update');

      const result = await useCase.execute(
        buildCommand({ businessHours: { ...NEW_HOURS, monday } }),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error.kind).toBe('validation');
        expect(result.error.message).toMatch(/^Monday: /);
      }
      expect(updateSpy).not.toHaveBeenCalled();
    });

    it('lets a closed day keep a backwards range', async () => {
      const result = await useCase.execute(
        buildCommand({
          businessHours: {
            ...NEW_HOURS,
            sunday: { enabled: false, openTime: '17:00', closeTime: '09:00' },
          },
        }),
      );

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
    it('replaces businessHours wholesale and returns the updated entity', async () => {
      const result = await useCase.execute(
        buildCommand({ id: 'business-1', businessHours: NEW_HOURS }),
      );

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.businessHours).toEqual(NEW_HOURS);
      }
    });

    it('correctly reflects a day being disabled', async () => {
      const result = await useCase.execute(
        buildCommand({ id: 'business-1', businessHours: NEW_HOURS }),
      );

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.businessHours.wednesday.enabled).toBe(false);
        expect(result.value.businessHours.saturday.enabled).toBe(true);
      }
    });

    it('sets updatedBy to the calling SecurityContext userId', async () => {
      const updateSpy = jest.spyOn(repository, 'update');

      await useCase.execute(buildCommand({ id: 'business-1' }));

      const [savedArg] = updateSpy.mock.calls[0];
      expect(savedArg.updatedBy).toBe('user-business-owner-1');
    });

    it('preserves unrelated fields, like name, slug, and locationDetails', async () => {
      const before = BUSINESS_TEST_DATA.find((b) => b.id === 'business-1');

      await useCase.execute(buildCommand({ id: 'business-1' }));

      const after = BUSINESS_TEST_DATA.find((b) => b.id === 'business-1');
      expect(after?.name).toBe(before?.name);
      expect(after?.slug).toBe(before?.slug);
      expect(after?.locationDetails).toEqual(before?.locationDetails);
    });
  });
});

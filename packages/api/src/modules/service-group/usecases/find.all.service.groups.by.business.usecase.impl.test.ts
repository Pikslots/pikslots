import { Test, TestingModule } from '@nestjs/testing';
import {
  err,
  IServiceGroupRepository,
  InfrastructureError,
} from '@pikslots/domain';

import { ServiceGroupRepositoryTestImpl } from '../repository/service.group.repository.fake.impl';
import { SERVICE_GROUP_TEST_DATA } from '../repository/service.group.test.data';
import { FindAllServiceGroupsByBusinessUseCaseImpl } from './find.all.service.groups.by.business.usecase.impl';
import { SecurityContext } from '../../../shared/security/context/security.context';

describe('FindAllServiceGroupsByBusinessUseCaseImpl', () => {
  let securityContext: SecurityContext;
  let useCase: FindAllServiceGroupsByBusinessUseCaseImpl;
  let repository: ServiceGroupRepositoryTestImpl;
  let originalData: typeof SERVICE_GROUP_TEST_DATA;

  beforeEach(async () => {
    securityContext = {
      userId: 'user-platform-owner',
      role: 'Platform Owner',
      businessId: null,
    }; // a Platform Owner reads every business, so the lookups below are not scoped

    if (!originalData) originalData = [...SERVICE_GROUP_TEST_DATA];

    SERVICE_GROUP_TEST_DATA.length = 0;
    SERVICE_GROUP_TEST_DATA.push(...originalData);

    repository = new ServiceGroupRepositoryTestImpl(SERVICE_GROUP_TEST_DATA);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FindAllServiceGroupsByBusinessUseCaseImpl,
        { provide: SecurityContext, useValue: securityContext },
        {
          provide: IServiceGroupRepository,
          useValue: repository,
        },
      ],
    }).compile();

    useCase = module.get(FindAllServiceGroupsByBusinessUseCaseImpl);
  });

  describe('successful execution', () => {
    it('returns every service group belonging to the requested business', async () => {
      const result = await useCase.execute('business-1');

      expect(result.ok).toBe(true);

      if (result.ok) {
        expect(result.value).toHaveLength(2); // adjust to your fixture
        expect(
          result.value.every((group) => group.businessId === 'business-1'),
        ).toBe(true);
      }
    });

    it('returns an empty array when the business has no service groups', async () => {
      const result = await useCase.execute('business-does-not-exist');

      expect(result.ok).toBe(true);

      if (result.ok) {
        expect(result.value).toEqual([]);
      }
    });
  });

  describe('repository interactions', () => {
    it('calls findAllByBusiness with the supplied businessId', async () => {
      const spy = jest.spyOn(repository, 'findAllByBusiness');

      await useCase.execute('business-123');

      expect(spy).toHaveBeenCalledWith('business-123');
    });
  });

  describe('repository failures', () => {
    it('propagates InfrastructureError from findAllByBusiness', async () => {
      const infraError: InfrastructureError = {
        kind: 'infrastructure',
        message: 'Database failure',
        timestamp: new Date(),
        cause: new Error('boom'),
      };

      jest
        .spyOn(repository, 'findAllByBusiness')
        .mockResolvedValueOnce(err(infraError));

      const result = await useCase.execute('business-1');

      expect(result.ok).toBe(false);

      if (!result.ok) {
        expect(result.error).toBe(infraError);
      }
    });
  });

  describe('business check', () => {
    it('lets a Standard member read their own business', async () => {
      securityContext.role = 'Standard';
      securityContext.businessId = 'business-1';

      const result = await useCase.execute('business-1');

      expect(result.ok).toBe(true);
    });

    it.each(['Business Owner', 'Admin', 'Enhanced', 'Standard'] as const)(
      'refuses a %s of another business without touching the repository',
      async (role) => {
        securityContext.role = role;
        securityContext.businessId = 'business-2';
        const spy = jest.spyOn(repository, 'findAllByBusiness');

        const result = await useCase.execute('business-1');

        expect(result.ok).toBe(false);
        if (!result.ok) expect(result.error.kind).toBe('unauthorized');
        expect(spy).not.toHaveBeenCalled();
      },
    );

    it('refuses a caller with no business', async () => {
      securityContext.role = 'Admin';
      securityContext.businessId = null;

      const result = await useCase.execute('business-1');

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.kind).toBe('unauthorized');
    });

    it('refuses No Access even inside their own business', async () => {
      securityContext.role = 'No Access';
      securityContext.businessId = 'business-1';

      const result = await useCase.execute('business-1');

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.kind).toBe('unauthorized');
    });

    it('lets a Platform Owner read any business', async () => {
      const result = await useCase.execute('business-1');

      expect(result.ok).toBe(true);
    });
  });
});

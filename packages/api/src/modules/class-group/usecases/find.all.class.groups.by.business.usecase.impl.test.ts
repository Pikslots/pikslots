import { Test, TestingModule } from '@nestjs/testing';
import {
  IClassGroupRepository,
  InfrastructureError,
  err,
} from '@pikslots/domain';
import { ClassGroupRepositoryTestImpl } from '../repository/class.group.repository.fake.impl';
import { CLASS_GROUP_TEST_DATA } from '../repository/class.group.test.data';
import { FindAllClassGroupsByBusinessUseCaseImpl } from './find.all.class.groups.by.business.usecase.impl';
import { SecurityContext } from '../../../shared/security/context/security.context';

describe('FindAllClassGroupsByBusinessUseCaseImpl', () => {
  let securityContext: SecurityContext;
  let useCase: FindAllClassGroupsByBusinessUseCaseImpl;
  let repository: ClassGroupRepositoryTestImpl;
  let originalData: typeof CLASS_GROUP_TEST_DATA;

  beforeEach(async () => {
    securityContext = {
      userId: 'user-platform-owner',
      role: 'Platform Owner',
      businessId: null,
    }; // a Platform Owner reads every business, so the lookups below are not scoped

    if (!originalData) originalData = [...CLASS_GROUP_TEST_DATA];
    CLASS_GROUP_TEST_DATA.length = 0;
    CLASS_GROUP_TEST_DATA.push(...originalData);

    repository = new ClassGroupRepositoryTestImpl(CLASS_GROUP_TEST_DATA);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FindAllClassGroupsByBusinessUseCaseImpl,
        { provide: SecurityContext, useValue: securityContext },
        { provide: IClassGroupRepository, useValue: repository },
      ],
    }).compile();

    useCase = module.get(FindAllClassGroupsByBusinessUseCaseImpl);
  });

  // ── Successful lookups ──────────────────────────────────────────────────

  describe('successful lookup', () => {
    it('returns all active, non-deleted class groups for a business', async () => {
      const result = await useCase.execute('business-1');

      expect(result.ok).toBe(true);
      if (result.ok) {
        const ids = result.value.map((g) => g.id);
        expect(ids).toContain('class-group-hair-1');
        expect(ids).toContain('class-group-nails-1');
        expect(ids).toHaveLength(2);
      }
    });

    it('excludes soft-deleted class groups', async () => {
      const result = await useCase.execute('business-1');

      expect(result.ok).toBe(true);
      if (result.ok) {
        const ids = result.value.map((g) => g.id);
        // class-group-old-1 is soft-deleted, also in business-1
        expect(ids).not.toContain('class-group-old-1');
      }
    });

    it('does not include class groups belonging to a different business', async () => {
      const result = await useCase.execute('business-1');

      expect(result.ok).toBe(true);
      if (result.ok) {
        const ids = result.value.map((g) => g.id);
        expect(ids).not.toContain('class-group-hair-2'); // business-2
        expect(ids).not.toContain('class-group-spa-1'); // business-3
      }
    });

    it('returns an empty array (ok, not an error) for a business with no class groups', async () => {
      const result = await useCase.execute('business-with-no-groups');

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value).toEqual([]);
      }
    });

    it('returns only the single group for a business that has exactly one', async () => {
      const result = await useCase.execute('business-2');

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value).toHaveLength(1);
        expect(result.value[0].id).toBe('class-group-hair-2');
      }
    });
  });

  // ── Repository interaction ─────────────────────────────────────────────

  describe('repository interaction', () => {
    it('calls findAllByBusiness with the given businessId', async () => {
      const findAllSpy = jest.spyOn(repository, 'findAllByBusiness');

      await useCase.execute('business-1');

      expect(findAllSpy).toHaveBeenCalledTimes(1);
      expect(findAllSpy).toHaveBeenCalledWith('business-1');
    });
  });

  // ── Repository failure propagation ─────────────────────────────────────

  describe('repository failure', () => {
    it('propagates an InfrastructureError from findAllByBusiness untouched', async () => {
      const infraError: InfrastructureError = {
        kind: 'infrastructure',
        message: 'Failed to find class groups by business',
        timestamp: new Date(),
        cause: new Error('connection lost'),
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

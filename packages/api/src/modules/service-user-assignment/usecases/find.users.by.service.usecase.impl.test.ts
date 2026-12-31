import { err, InfrastructureError } from '@pikslots/domain';
import { FindUsersByServiceUseCaseImpl } from './find.users.by.service.usecase.impl';
import { ServiceUserAssignmentRepositoryTestImpl } from '../repository/service.user.assignment.repository.fake.impl';
import { SERVICE_USER_ASSIGNMENT_TEST_DATA } from '../repository/service.user.assignment.test.data';
import { SecurityContext } from '../../../shared/security/context/security.context';

describe('FindUsersByServiceUseCaseImpl', () => {
  let securityContext: SecurityContext;
  let repository: ServiceUserAssignmentRepositoryTestImpl;
  let useCase: FindUsersByServiceUseCaseImpl;

  beforeEach(() => {
    securityContext = {
      userId: 'user-platform-owner',
      role: 'Platform Owner',
      businessId: null,
    }; // a Platform Owner reads every business, so the lookups below are not scoped

    repository = new ServiceUserAssignmentRepositoryTestImpl(
      SERVICE_USER_ASSIGNMENT_TEST_DATA,
    );

    useCase = new FindUsersByServiceUseCaseImpl(repository, securityContext);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('execute', () => {
    it('should return all users assigned to a service', async () => {
      const result = await useCase.execute('service-1');

      expect(result.ok).toBe(true);

      if (result.ok) {
        expect(result.value).toHaveLength(2);

        expect(result.value).toEqual([
          {
            id: 'user-1',
            firstName: 'First-user-1',
            lastName: 'Last-user-1',
          },
          {
            id: 'user-2',
            firstName: 'First-user-2',
            lastName: 'Last-user-2',
          },
        ]);
      }
    });

    it('should return an empty array when the service has no assigned users', async () => {
      const result = await useCase.execute('unknown-service');

      expect(result.ok).toBe(true);

      if (result.ok) {
        expect(result.value).toEqual([]);
      }
    });

    it('should not return soft deleted assignments', async () => {
      const result = await useCase.execute('service-4');

      expect(result.ok).toBe(true);

      if (result.ok) {
        expect(result.value).toEqual([]);
      }
    });

    it('should call repository with the correct service id', async () => {
      const spy = jest.spyOn(repository, 'findUsersByService');

      await useCase.execute('service-1');

      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith('service-1', null);
    });

    it('should propagate InfrastructureError returned by repository', async () => {
      const infrastructureError: InfrastructureError = {
        kind: 'infrastructure',
        message: 'Database connection failed',
        timestamp: new Date(),
        cause: new Error('DB Error'),
      };

      jest
        .spyOn(repository, 'findUsersByService')
        .mockResolvedValueOnce(err(infrastructureError));

      const result = await useCase.execute('service-1');

      expect(result.ok).toBe(false);

      if (!result.ok) {
        expect(result.error).toBe(infrastructureError);
      }
    });
  });

  describe('business scope', () => {
    it("limits the lookup to the caller's business", async () => {
      securityContext.role = 'Standard';
      securityContext.businessId = 'business-1';
      const spy = jest.spyOn(repository, 'findUsersByService');

      const result = await useCase.execute('service-1');

      expect(spy).toHaveBeenCalledWith('service-1', 'business-1');
      expect(result.ok).toBe(true);
      if (result.ok) expect(result.value.length).toBeGreaterThan(0);
    });

    it('returns nothing for a record of another business', async () => {
      securityContext.role = 'Admin';
      securityContext.businessId = 'business-other';

      const result = await useCase.execute('service-1');

      expect(result.ok).toBe(true);
      if (result.ok) expect(result.value).toEqual([]);
    });

    it.each([
      ['Admin', null],
      ['No Access', 'business-1'],
    ] as const)(
      'returns nothing to a %s with business %s, without a lookup',
      async (role, businessId) => {
        securityContext.role = role;
        securityContext.businessId = businessId;
        const spy = jest.spyOn(repository, 'findUsersByService');

        const result = await useCase.execute('service-1');

        expect(result.ok).toBe(true);
        if (result.ok) expect(result.value).toEqual([]);
        expect(spy).not.toHaveBeenCalled();
      },
    );
  });
});

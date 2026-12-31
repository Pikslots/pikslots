import { Test, TestingModule } from '@nestjs/testing';
import {
  err,
  IClassGroupAssignmentRepository,
  InfrastructureError,
} from '@pikslots/domain';
import { FindClassesByGroupUseCaseImpl } from './find.classes.by.group.usecase.impl';
import { ClassGroupAssignmentRepositoryTestImpl } from '../repository/class.group.assignment.repository.fake.impl';
import { CLASS_GROUP_ASSIGNMENT_TEST_DATA } from '../repository/class.group.assignment.fake.data';
import { SecurityContext } from '../../../shared/security/context/security.context';

describe('FindClassesByGroupUseCaseImpl', () => {
  let securityContext: SecurityContext;
  let useCase: FindClassesByGroupUseCaseImpl;
  let repository: ClassGroupAssignmentRepositoryTestImpl;
  let originalData: typeof CLASS_GROUP_ASSIGNMENT_TEST_DATA;

  beforeEach(async () => {
    securityContext = {
      userId: 'user-platform-owner',
      role: 'Platform Owner',
      businessId: null,
    }; // a Platform Owner reads every business, so the lookups below are not scoped

    if (!originalData) originalData = [...CLASS_GROUP_ASSIGNMENT_TEST_DATA];
    CLASS_GROUP_ASSIGNMENT_TEST_DATA.length = 0;
    CLASS_GROUP_ASSIGNMENT_TEST_DATA.push(...originalData);

    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        FindClassesByGroupUseCaseImpl,
        { provide: SecurityContext, useValue: securityContext },
        {
          provide: IClassGroupAssignmentRepository,
          useClass: ClassGroupAssignmentRepositoryTestImpl,
        },
      ],
    }).compile();

    useCase = moduleRef.get(FindClassesByGroupUseCaseImpl);
    repository = moduleRef.get(IClassGroupAssignmentRepository);
  });

  describe('successful lookup', () => {
    it('returns all active classes assigned to the group', async () => {
      const result = await useCase.execute('group-morning-1');

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value).toEqual(
          expect.arrayContaining([
            { id: 'class-yoga-1', title: 'Yoga' },
            { id: 'class-pilates-1', title: 'Pilates' },
          ]),
        );
        expect(result.value).toHaveLength(2);
      }
    });

    it('excludes soft-deleted assignments', async () => {
      const result = await useCase.execute('group-morning-1');

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.some((c) => c.id === 'class-spin-1')).toBe(false);
      }
    });

    it('returns an empty array for a group with no assignments', async () => {
      const result = await useCase.execute('group-nonexistent');

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value).toEqual([]);
      }
    });

    it('does not return classes belonging to a different group', async () => {
      const result = await useCase.execute('group-morning-1');

      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.some((c) => c.id === 'class-hiit-1')).toBe(false);
      }
    });
  });

  describe('repository interactions', () => {
    it('calls findClassesByGroup with the given classGroupId', async () => {
      const spy = jest.spyOn(repository, 'findClassesByGroup');

      await useCase.execute('group-morning-1');

      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenCalledWith('group-morning-1', null);
    });
  });

  describe('repository failures', () => {
    it('propagates an InfrastructureError from findClassesByGroup', async () => {
      const infraError: InfrastructureError = {
        kind: 'infrastructure',
        message: 'Failed to find classes by group',
        timestamp: new Date(),
        cause: new Error('boom'),
      };
      jest
        .spyOn(repository, 'findClassesByGroup')
        .mockResolvedValueOnce(err(infraError));

      const result = await useCase.execute('group-morning-1');

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toEqual(infraError);
      }
    });
  });

  describe('business scope', () => {
    it("limits the lookup to the caller's business", async () => {
      securityContext.role = 'Standard';
      securityContext.businessId = 'business-1';
      const spy = jest.spyOn(repository, 'findClassesByGroup');

      const result = await useCase.execute('group-morning-1');

      expect(spy).toHaveBeenCalledWith('group-morning-1', 'business-1');
      expect(result.ok).toBe(true);
      if (result.ok) expect(result.value.length).toBeGreaterThan(0);
    });

    it('returns nothing for a record of another business', async () => {
      securityContext.role = 'Admin';
      securityContext.businessId = 'business-other';

      const result = await useCase.execute('group-morning-1');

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
        const spy = jest.spyOn(repository, 'findClassesByGroup');

        const result = await useCase.execute('group-morning-1');

        expect(result.ok).toBe(true);
        if (result.ok) expect(result.value).toEqual([]);
        expect(spy).not.toHaveBeenCalled();
      },
    );
  });
});

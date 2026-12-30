import { Test, TestingModule } from '@nestjs/testing';
import { IUserRepository, UserRole } from '@pikslots/domain';
import { UserRepositoryTestImpl } from '../repository/user.repository.fake.impl';
import { GetAllUsersByRoleUseCaseImpl } from './get.all.users.by.role.usecase.impl';

describe('GetAllUsersByRoleUseCaseImpl', () => {
  let useCase: GetAllUsersByRoleUseCaseImpl;

  const QUERY_PERMISSIONS: Record<UserRole, UserRole[]> = {
    'Platform Owner': [
      'Platform Owner',
      'Business Owner',
      'Admin',
      'Enhanced',
      'Standard',
      'No Access',
    ],
    'Business Owner': ['Admin', 'Enhanced', 'Standard', 'No Access'],
    Admin: ['Enhanced', 'Standard', 'No Access'],
    Enhanced: [],
    Standard: [],
    'No Access': [],
  };

  const ALL_ROLES: UserRole[] = [
    'Platform Owner',
    'Business Owner',
    'Admin',
    'Enhanced',
    'Standard',
    'No Access',
  ];

  beforeEach(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        GetAllUsersByRoleUseCaseImpl,
        {
          provide: IUserRepository,
          useClass: UserRepositoryTestImpl,
        },
      ],
    }).compile();

    useCase = moduleRef.get(GetAllUsersByRoleUseCaseImpl);
  });

  describe('authorized role queries', () => {
    for (const callerRole of ALL_ROLES) {
      for (const targetRole of QUERY_PERMISSIONS[callerRole]) {
        it(`${callerRole} can query ${targetRole}`, async () => {
          const result = await useCase.execute(
            callerRole,
            targetRole,
            'business-1',
          );

          expect(result.ok).toBe(true);

          if (result.ok) {
            expect(result.value).toBeDefined();

            // Every returned user should have the queried role
            expect(result.value.every((user) => user.role === targetRole)).toBe(
              true,
            );
          }
        });
      }
    }
  });

  describe('unauthorized role queries', () => {
    for (const callerRole of ALL_ROLES) {
      const forbiddenRoles = ALL_ROLES.filter(
        (role) => !QUERY_PERMISSIONS[callerRole].includes(role),
      );

      for (const targetRole of forbiddenRoles) {
        it(`${callerRole} cannot query ${targetRole}`, async () => {
          const result = await useCase.execute(
            callerRole,
            targetRole,
            'business-1',
          );

          expect(result.ok).toBe(false);

          if (!result.ok && result.error.kind === 'role_query_not_authorized') {
            expect(result.error.message).toBeDefined();
            expect(result.error.callerRole).toBe(callerRole);
            expect(result.error.queriedRole).toBe(targetRole);
          } else {
            throw new Error('Expected role_query_not_authorized error');
          }
        });
      }
    }
  });

  describe('business scope', () => {
    it("only returns users of the caller's own business", async () => {
      const own = await useCase.execute(
        'Business Owner',
        'Standard',
        'business-1',
      );
      const other = await useCase.execute(
        'Business Owner',
        'Standard',
        'business-2',
      );

      expect(own.ok && own.value.length).toBeGreaterThan(0);
      expect(
        own.ok && own.value.every((user) => user.businessId === 'business-1'),
      ).toBe(true);
      expect(other.ok && other.value).toEqual([]); // business-2 has no Standard users, and business-1's must not leak
    });

    it('returns nothing to a caller with no business', async () => {
      const result = await useCase.execute('Admin', 'Standard', null);

      expect(result.ok && result.value).toEqual([]);
    });

    it('lets a Platform Owner see the role across every business', async () => {
      const result = await useCase.execute(
        'Platform Owner',
        'Business Owner',
        'business-1',
      );

      expect(result.ok && result.value.map((user) => user.id).sort()).toEqual([
        'user-business-owner-1',
        'user-business-owner-2',
      ]);
    });
  });
});

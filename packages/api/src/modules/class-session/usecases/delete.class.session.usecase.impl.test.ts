import { Test } from '@nestjs/testing';
import { IClassSessionRepository, type UserRole } from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { ClassSessionRepositoryTestImpl } from '../repository/class.session.repository.fake.impl';
import { CLASS_SESSION_TEST_DATA } from '../repository/class.session.test.data';
import { DeleteClassSessionUseCaseImpl } from './delete.class.session.usecase.impl';
import {
  resetClassSessionTestDataBeforeEach,
  securityContextFor,
} from './class.session.test.helpers';

async function build(role: UserRole, userId?: string, businessId?: string) {
  const moduleRef = await Test.createTestingModule({
    providers: [
      DeleteClassSessionUseCaseImpl,
      {
        provide: IClassSessionRepository,
        useClass: ClassSessionRepositoryTestImpl,
      },
      {
        provide: SecurityContext,
        useValue: securityContextFor(role, userId, businessId),
      },
    ],
  }).compile();
  return moduleRef.get(DeleteClassSessionUseCaseImpl);
}

describe('DeleteClassSessionUseCaseImpl', () => {
  resetClassSessionTestDataBeforeEach();

  it.each(['Business Owner', 'Admin', 'Platform Owner'] as const)(
    'lets %s soft delete a session',
    async (role) => {
      const useCase = await build(role);

      const result = await useCase.execute({
        id: 'class-session-yoga-1',
        deletedBy: 'user-business-owner-1',
      });

      expect(result.ok).toBe(true);
      const row = CLASS_SESSION_TEST_DATA.find(
        (s) => s.id === 'class-session-yoga-1',
      );
      expect(row?.isDeleted).toBe(true);
      expect(row?.deletedBy).toBe('user-business-owner-1');
    },
  );

  it.each(['Enhanced', 'Standard'] as const)(
    'stops %s deleting, even a session they run',
    async (role) => {
      const useCase = await build(role, 'user-standard-1');

      const result = await useCase.execute({
        id: 'class-session-yoga-1',
        deletedBy: 'user-standard-1',
      });

      expect(!result.ok && result.error.kind).toBe('unauthorized');
    },
  );

  it('stops a Business Owner from another business', async () => {
    const useCase = await build(
      'Business Owner',
      'user-business-owner-2',
      'business-2',
    );

    const result = await useCase.execute({
      id: 'class-session-yoga-1',
      deletedBy: 'user-business-owner-2',
    });

    expect(!result.ok && result.error.kind).toBe('unauthorized');
  });

  it('returns class_session_not_found when already deleted', async () => {
    const useCase = await build('Business Owner');

    const result = await useCase.execute({
      id: 'class-session-deleted-1',
      deletedBy: 'user-business-owner-1',
    });

    expect(!result.ok && result.error.kind).toBe('class_session_not_found');
  });
});

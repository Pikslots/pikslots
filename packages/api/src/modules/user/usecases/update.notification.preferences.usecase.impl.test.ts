import { getQueueToken } from '@nestjs/bullmq';
import { Test } from '@nestjs/testing';
import { IUserRepository } from '@pikslots/domain';
import { UserRepositoryTestImpl } from '../repository/user.repository.fake.impl';
import { UpdateNotificationPreferencesUseCaseImpl } from './update.notification.preferences.usecase.impl';
import { SecurityContext } from 'src/shared/security/context/security.context';
import {
  AUDIT_LOG_QUEUE,
  PIKSLOT_EVENTS,
} from 'src/shared/queue/jobs/pikslot.events';

const PREFERENCES = {
  notificationMode: 'focus',
  soundEnabled: false,
  soundType: 'whistle',
} as const;

async function buildUseCase(userId: string) {
  const auditAdd = jest.fn().mockResolvedValue(undefined);
  const moduleRef = await Test.createTestingModule({
    providers: [
      UpdateNotificationPreferencesUseCaseImpl,
      { provide: IUserRepository, useClass: UserRepositoryTestImpl },
      { provide: getQueueToken(AUDIT_LOG_QUEUE), useValue: { add: auditAdd } },
      {
        provide: SecurityContext,
        useValue: { userId, role: 'Standard', businessId: 'business-1' },
      },
    ],
  }).compile();

  return {
    useCase: moduleRef.get(UpdateNotificationPreferencesUseCaseImpl),
    repository: moduleRef.get<UserRepositoryTestImpl>(IUserRepository),
    auditAdd,
  };
}

describe('UpdateNotificationPreferencesUseCaseImpl', () => {
  it('returns user_not_found when the caller no longer exists', async () => {
    const { useCase } = await buildUseCase('non-existent');

    const result = await useCase.execute({
      notificationPreferences: PREFERENCES,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('user_not_found');
  });

  it("updates the caller's own preferences, persists them and logs an audit event", async () => {
    const { useCase, repository, auditAdd } =
      await buildUseCase('user-standard-1');

    const result = await useCase.execute({
      notificationPreferences: PREFERENCES,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.notificationPreferences).toEqual(PREFERENCES);
    expect(result.value.updatedBy).toBe('user-standard-1');

    const stored = await repository.findById('user-standard-1');
    expect(stored.ok && stored.value?.notificationPreferences).toEqual(
      PREFERENCES,
    );

    expect(auditAdd).toHaveBeenCalledWith(
      PIKSLOT_EVENTS.AUDIT_LOG.USER_NOTIFICATION_PREFERENCES_UPDATED,
      expect.objectContaining({
        entityType: 'user',
        entityId: 'user-standard-1',
      }),
    );
  });
});

import { getQueueToken } from '@nestjs/bullmq';
import { Test } from '@nestjs/testing';
import { IUserRepository } from '@pikslots/domain';
import { UserRepositoryTestImpl } from '../repository/user.repository.fake.impl';
import { UpdateAppointmentRemindersUseCaseImpl } from './update.appointment.reminders.usecase.impl';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { AUDIT_LOG_QUEUE } from '../../../shared/queue/jobs/pikslot.events';

const REMINDERS = {
  reminderEnabled: false,
  reminderMinutesBefore: 30,
  reminderSoundType: 'whistle',
} as const;

async function buildUseCase(userId: string) {
  const auditAdd = jest.fn().mockResolvedValue(undefined);
  const moduleRef = await Test.createTestingModule({
    providers: [
      UpdateAppointmentRemindersUseCaseImpl,
      { provide: IUserRepository, useClass: UserRepositoryTestImpl },
      { provide: getQueueToken(AUDIT_LOG_QUEUE), useValue: { add: auditAdd } },
      {
        provide: SecurityContext,
        useValue: { userId, role: 'Standard', businessId: 'business-1' },
      },
    ],
  }).compile();

  return {
    useCase: moduleRef.get(UpdateAppointmentRemindersUseCaseImpl),
    repository: moduleRef.get<UserRepositoryTestImpl>(IUserRepository),
    auditAdd,
  };
}

describe('UpdateAppointmentRemindersUseCaseImpl', () => {
  it('returns user_not_found when the caller no longer exists', async () => {
    const { useCase } = await buildUseCase('non-existent');

    const result = await useCase.execute({
      appointmentReminders: REMINDERS,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('user_not_found');
  });

  it("updates the caller's own reminders, and persists them", async () => {
    const { useCase, repository } = await buildUseCase('user-standard-1');

    const result = await useCase.execute({
      appointmentReminders: REMINDERS,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.appointmentReminders).toEqual(REMINDERS);
    expect(result.value.updatedBy).toBe('user-standard-1');

    const stored = await repository.findById('user-standard-1');
    expect(stored.ok && stored.value?.appointmentReminders).toEqual(REMINDERS);
  });
});

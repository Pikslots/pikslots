import { Test } from '@nestjs/testing';
import {
  IClassRepository,
  IClassSessionRepository,
  IUserRepository,
  type RegisterClassSessionCommand,
  type UserRole,
} from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { ClassRepositoryTestImpl } from '../../class/repository/class.repository.fake.impl';
import { UserRepositoryTestImpl } from '../../user/repository/user.repository.fake.impl';
import { ClassSessionRepositoryTestImpl } from '../repository/class.session.repository.fake.impl';
import { CLASS_SESSION_TEST_DATA } from '../repository/class.session.test.data';
import { RegisterClassSessionUseCaseImpl } from './register.class.session.usecase.impl';
import {
  resetClassSessionTestDataBeforeEach,
  securityContextFor,
} from './class.session.test.helpers';

jest.mock('uuid', () => ({
  v7: () => '0193a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b',
}));

function command(
  overrides: Partial<RegisterClassSessionCommand> = {},
): RegisterClassSessionCommand {
  return {
    businessId: 'business-1',
    classId: 'class-yoga-1',
    userId: 'user-standard-1',
    startTime: '2026-12-20T09:00:00.000Z',
    endTime: '2026-12-20T10:00:00.000Z',
    cost: 25,
    durationInMins: 60,
    seats: 2,
    customerIds: ['customer-1', 'customer-2'],
    label: 'Confirmed',
    createdBy: 'user-business-owner-1',
    ...overrides,
  };
}

async function build(role: UserRole, userId?: string, businessId?: string) {
  const moduleRef = await Test.createTestingModule({
    providers: [
      RegisterClassSessionUseCaseImpl,
      {
        provide: IClassSessionRepository,
        useClass: ClassSessionRepositoryTestImpl,
      },
      { provide: IClassRepository, useClass: ClassRepositoryTestImpl },
      { provide: IUserRepository, useClass: UserRepositoryTestImpl },
      {
        provide: SecurityContext,
        useValue: securityContextFor(role, userId, businessId),
      },
    ],
  }).compile();
  return moduleRef.get(RegisterClassSessionUseCaseImpl);
}

describe('RegisterClassSessionUseCaseImpl', () => {
  resetClassSessionTestDataBeforeEach();

  it('creates a session with the class title and colour and saves its guests', async () => {
    const useCase = await build('Business Owner');

    const result = await useCase.execute(command());

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.title).toBe('Morning Yoga Flow');
    expect(result.value.colorCode).toBe('#0d9488');
    expect(result.value.cost).toBe(25); // per-session value, not the class's 20
    expect(result.value.sessionRef).toMatch(/^CS[0-9A-Z]{7}$/);
    expect(result.value.guestCustomerIds).toEqual(['customer-1', 'customer-2']);
    expect(CLASS_SESSION_TEST_DATA.some((s) => s.id === result.value.id)).toBe(
      true,
    );
  });

  it('refuses a session that overlaps another session of the same provider', async () => {
    const useCase = await build('Business Owner');

    // class-session-yoga-1 runs 09:00–10:00 on 2026-12-16 for user-standard-1
    const result = await useCase.execute(
      command({
        startTime: '2026-12-16T09:15:00.000Z',
        endTime: '2026-12-16T09:45:00.000Z',
        durationInMins: 30,
        customerIds: ['customer-1'],
      }),
    );

    expect(!result.ok && result.error.kind).toBe('class_session_conflict');
  });

  it('allows a session at the same time for another provider', async () => {
    const useCase = await build('Business Owner');

    const result = await useCase.execute(
      command({
        userId: 'user-business-owner-1',
        startTime: '2026-12-16T09:15:00.000Z',
        endTime: '2026-12-16T09:45:00.000Z',
        durationInMins: 30,
        customerIds: ['customer-1'],
      }),
    );

    expect(result.ok).toBe(true);
  });

  it('allows a session that starts when another one ends', async () => {
    const useCase = await build('Business Owner');

    const result = await useCase.execute(
      command({
        startTime: '2026-12-16T10:00:00.000Z',
        endTime: '2026-12-16T11:00:00.000Z',
      }),
    );

    expect(result.ok).toBe(true);
  });

  it('rejects a duration that does not match the start and end', async () => {
    const useCase = await build('Business Owner');

    const result = await useCase.execute(command({ durationInMins: 5 }));

    expect(!result.ok && result.error.kind).toBe('validation');
  });

  it('rejects more guests than seats with seats_exceeded', async () => {
    const useCase = await build('Business Owner');

    const result = await useCase.execute(
      command({ seats: 1, customerIds: ['customer-1', 'customer-2'] }),
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toMatchObject({
      kind: 'seats_exceeded',
      guests: 2,
      seats: 1,
    });
  });

  it('rejects an end time that is not after the start', async () => {
    const useCase = await build('Business Owner');

    const result = await useCase.execute(
      command({ endTime: '2026-12-20T09:00:00.000Z' }),
    );

    expect(!result.ok && result.error.kind).toBe('validation');
  });

  it('rejects a class from another business', async () => {
    const useCase = await build('Business Owner');

    const result = await useCase.execute(
      command({ classId: 'class-business-2-1' }),
    );

    expect(!result.ok && result.error.kind).toBe('class_not_found');
  });

  it('rejects a deleted class', async () => {
    const useCase = await build('Business Owner');

    const result = await useCase.execute(
      command({ classId: 'class-deleted-1' }),
    );

    expect(!result.ok && result.error.kind).toBe('class_not_found');
  });

  it('rejects a provider from another business', async () => {
    const useCase = await build('Business Owner');

    const result = await useCase.execute(
      command({ userId: 'user-business-owner-2' }),
    );

    expect(!result.ok && result.error.kind).toBe('user_not_found');
  });

  it('rejects a guest from another business or a deleted guest', async () => {
    const useCase = await build('Business Owner');

    const otherBusiness = await useCase.execute(
      command({ customerIds: ['customer-business-2-1'] }),
    );
    const deleted = await useCase.execute(
      command({ customerIds: ['customer-deleted-1'] }),
    );

    expect(!otherBusiness.ok && otherBusiness.error).toMatchObject({
      kind: 'customer_not_found',
      value: 'customer-business-2-1',
    });
    expect(!deleted.ok && deleted.error.kind).toBe('customer_not_found');
  });

  it('lets a Standard user create a session they run', async () => {
    const useCase = await build('Standard', 'user-standard-1');

    const result = await useCase.execute(
      command({ userId: 'user-standard-1' }),
    );

    expect(result.ok).toBe(true);
  });

  it('stops a Standard user creating a session for someone else', async () => {
    const useCase = await build('Standard', 'user-standard-1');

    const result = await useCase.execute(command({ userId: 'user-admin-1' }));

    expect(!result.ok && result.error.kind).toBe('unauthorized');
  });

  it('stops a Business Owner creating a session in another business', async () => {
    const useCase = await build(
      'Business Owner',
      'user-business-owner-2',
      'business-2',
    );

    const result = await useCase.execute(command());

    expect(!result.ok && result.error.kind).toBe('unauthorized');
  });
});

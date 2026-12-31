import { Test } from '@nestjs/testing';
import { IClassSessionRepository, type UserRole } from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { ClassSessionRepositoryTestImpl } from '../repository/class.session.repository.fake.impl';
import { FindClassSessionByIdUseCaseImpl } from './find.class.session.by.id.usecase.impl';
import { FindClassSessionsByBusinessUseCaseImpl } from './find.class.sessions.by.business.usecase.impl';
import { FindClassSessionsByCustomerUseCaseImpl } from './find.class.sessions.by.customer.usecase.impl';
import { securityContextFor } from './class.session.test.helpers';

async function build(role: UserRole, userId?: string, businessId?: string) {
  const moduleRef = await Test.createTestingModule({
    providers: [
      FindClassSessionByIdUseCaseImpl,
      FindClassSessionsByBusinessUseCaseImpl,
      FindClassSessionsByCustomerUseCaseImpl,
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
  return {
    byId: moduleRef.get(FindClassSessionByIdUseCaseImpl),
    byBusiness: moduleRef.get(FindClassSessionsByBusinessUseCaseImpl),
    byCustomer: moduleRef.get(FindClassSessionsByCustomerUseCaseImpl),
  };
}

const DAY = {
  startDateTime: '2026-12-16T00:00:00.000Z',
  endDateTime: '2026-12-17T00:00:00.000Z',
};

describe('FindClassSessionByIdUseCaseImpl', () => {
  it('returns the session with guest names', async () => {
    const { byId } = await build('Business Owner');

    const result = await byId.execute('class-session-yoga-1');

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.session.guestCount).toBe(2);
    expect(result.value.guests.map((g) => g.customerId)).toEqual([
      'customer-1',
      'customer-2',
    ]);
    expect(result.value.guests[0].fullName.firstName).toBe('Alice');
  });

  it('hides deleted sessions', async () => {
    const { byId } = await build('Business Owner');

    const result = await byId.execute('class-session-deleted-1');

    expect(!result.ok && result.error.kind).toBe('class_session_not_found');
  });

  it('lets a Standard user see only sessions they run', async () => {
    const { byId } = await build('Standard', 'user-standard-1');

    expect((await byId.execute('class-session-yoga-1')).ok).toBe(true);
    const other = await byId.execute('class-session-pilates-1');
    expect(!other.ok && other.error.kind).toBe('unauthorized');
  });

  it('stops callers from another business', async () => {
    const { byId } = await build('Admin', 'user-admin-x', 'business-2');

    const result = await byId.execute('class-session-yoga-1');

    expect(!result.ok && result.error.kind).toBe('unauthorized');
  });
});

describe('FindClassSessionsByBusinessUseCaseImpl', () => {
  it('returns every overlapping session in range for elevated roles, oldest first', async () => {
    const { byBusiness } = await build('Enhanced', 'user-enhanced-1');

    const result = await byBusiness.execute({
      businessId: 'business-1',
      ...DAY,
    });

    expect(result.ok && result.value.map((s) => s.id)).toEqual([
      'class-session-yoga-1',
      'class-session-pilates-1',
    ]);
  });

  it('filters by provider', async () => {
    const { byBusiness } = await build('Admin', 'user-admin-1');

    const result = await byBusiness.execute({
      businessId: 'business-1',
      ...DAY,
      userId: 'user-admin-1',
    });

    expect(result.ok && result.value.map((s) => s.id)).toEqual([
      'class-session-pilates-1',
    ]);
  });

  it('excludes sessions outside the range', async () => {
    const { byBusiness } = await build('Admin', 'user-admin-1');

    const result = await byBusiness.execute({
      businessId: 'business-1',
      startDateTime: '2026-12-16T10:15:00.000Z', // pilates ends exactly here
      endDateTime: '2026-12-17T00:00:00.000Z',
    });

    expect(result.ok && result.value).toEqual([]);
  });

  it('requires a Standard user to ask for their own sessions', async () => {
    const { byBusiness } = await build('Standard', 'user-standard-1');

    const all = await byBusiness.execute({ businessId: 'business-1', ...DAY });
    const own = await byBusiness.execute({
      businessId: 'business-1',
      ...DAY,
      userId: 'user-standard-1',
    });

    expect(!all.ok && all.error.kind).toBe('unauthorized');
    expect(own.ok && own.value.map((s) => s.id)).toEqual([
      'class-session-yoga-1',
    ]);
  });

  it('stops callers from another business', async () => {
    const { byBusiness } = await build('Admin', 'user-admin-x', 'business-2');

    const result = await byBusiness.execute({
      businessId: 'business-1',
      ...DAY,
    });

    expect(!result.ok && result.error.kind).toBe('unauthorized');
  });
});

describe('FindClassSessionsByCustomerUseCaseImpl', () => {
  it('returns every session the customer is a guest on', async () => {
    const { byCustomer } = await build('Business Owner');

    const result = await byCustomer.execute('business-1', 'customer-2');

    expect(result.ok && result.value.map((s) => s.id)).toEqual([
      'class-session-yoga-1',
      'class-session-pilates-1',
    ]);
  });

  it('gives a Standard user only the sessions they run', async () => {
    const { byCustomer } = await build('Standard', 'user-standard-1');

    const result = await byCustomer.execute('business-1', 'customer-2');

    expect(result.ok && result.value.map((s) => s.id)).toEqual([
      'class-session-yoga-1',
    ]);
  });

  it('stops callers from another business', async () => {
    const { byCustomer } = await build('Admin', 'user-admin-x', 'business-2');

    const result = await byCustomer.execute('business-1', 'customer-2');

    expect(!result.ok && result.error.kind).toBe('unauthorized');
  });
});

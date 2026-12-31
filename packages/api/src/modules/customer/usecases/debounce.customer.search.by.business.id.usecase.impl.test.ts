import { Test, TestingModule } from '@nestjs/testing';
import { ICustomerRepository } from '@pikslots/domain';
import { CustomerRepositoryTestImpl } from '../repository/customer.repository.fake.impl';
import { DebounceCustomerSearchByBusinessIdUseCaseImpl } from './debounce.customer.search.by.business.id.usecase.impl';
import { SecurityContext } from '../../../shared/security/context/security.context';

describe('DebounceCustomerSearchByBusinessIdUseCaseImpl', () => {
  let useCase: DebounceCustomerSearchByBusinessIdUseCaseImpl;
  let repository: CustomerRepositoryTestImpl;
  let securityContext: SecurityContext;

  beforeEach(async () => {
    securityContext = {
      userId: 'user-standard-1',
      role: 'Standard',
      businessId: 'business-1',
    };

    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        DebounceCustomerSearchByBusinessIdUseCaseImpl,
        { provide: ICustomerRepository, useClass: CustomerRepositoryTestImpl },
        { provide: SecurityContext, useValue: securityContext },
      ],
    }).compile();

    useCase = moduleRef.get(DebounceCustomerSearchByBusinessIdUseCaseImpl);
    repository = moduleRef.get(ICustomerRepository);
  });

  it("returns matching customers of the caller's own business", async () => {
    const result = await useCase.execute('business-1', 'alice');

    expect(result.ok).toBe(true);
    if (result.ok)
      expect(result.value.map((c) => c.fullName.firstName)).toEqual(['Alice']);
  });

  it('returns an empty list when nothing matches', async () => {
    const result = await useCase.execute('business-1', 'no-such-name');

    expect(result.ok && result.value).toEqual([]);
  });

  it.each(['Business Owner', 'Admin', 'Enhanced', 'Standard'] as const)(
    'refuses a %s searching another business, without a lookup',
    async (role) => {
      securityContext.role = role;
      const spy = jest.spyOn(repository, 'debounceCustomerSearchByBusiness');

      const result = await useCase.execute('business-2', 'derek');

      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.error.kind).toBe('unauthorized');
      expect(spy).not.toHaveBeenCalled();
    },
  );

  it('refuses No Access inside their own business', async () => {
    securityContext.role = 'No Access';

    const result = await useCase.execute('business-1', 'alice');

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('unauthorized');
  });

  it('lets a Platform Owner search any business', async () => {
    securityContext.role = 'Platform Owner';

    const result = await useCase.execute('business-2', 'derek');

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value).toHaveLength(1);
  });
});

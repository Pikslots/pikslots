import { Test, TestingModule } from '@nestjs/testing';
import { Customer, ICustomerRepository } from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { CustomerRepositoryTestImpl } from '../repository/customer.repository.fake.impl';
import { ExportCustomersByBusinessUseCaseImpl } from './export.customers.by.business.usecase.impl';

async function collect(stream: AsyncIterable<Customer>): Promise<Customer[]> {
  const customers: Customer[] = [];
  for await (const customer of stream) customers.push(customer);
  return customers;
}

describe('ExportCustomersByBusinessUseCaseImpl', () => {
  let useCase: ExportCustomersByBusinessUseCaseImpl;
  let securityContext: SecurityContext;

  beforeEach(async () => {
    securityContext = {
      userId: 'user-business-owner-1',
      role: 'Business Owner',
      businessId: 'business-1',
    };

    const moduleRef: TestingModule = await Test.createTestingModule({
      providers: [
        ExportCustomersByBusinessUseCaseImpl,
        { provide: ICustomerRepository, useClass: CustomerRepositoryTestImpl },
        { provide: SecurityContext, useValue: securityContext },
      ],
    }).compile();

    useCase = moduleRef.get(ExportCustomersByBusinessUseCaseImpl);
  });

  it('streams the active customers of the caller business', async () => {
    const result = await useCase.execute('business-1');
    if (!result.ok) throw new Error('expected ok');

    const customers = await collect(result.value);
    expect(customers.map((c) => c.id)).toEqual([
      'customer-1',
      'customer-2',
      'customer-3',
    ]);
  });

  it('leaves out soft-deleted customers', async () => {
    const result = await useCase.execute('business-1');
    if (!result.ok) throw new Error('expected ok');

    const ids = (await collect(result.value)).map((c) => c.id);
    expect(ids).not.toContain('customer-deleted-1');
  });

  it('denies a caller from another business', async () => {
    const result = await useCase.execute('business-2');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.kind).toBe('unauthorized');
  });

  it.each(['Admin', 'Enhanced', 'Standard', 'No Access'] as const)(
    'denies %s, even in their own business',
    async (role) => {
      Object.assign(securityContext, { role });
      const result = await useCase.execute('business-1');
      if (result.ok) throw new Error('expected an error');
      expect(result.error.kind).toBe('unauthorized');
    },
  );

  it('lets a Platform Owner export any business', async () => {
    Object.assign(securityContext, {
      role: 'Platform Owner',
      businessId: 'some-other-business',
    });
    const result = await useCase.execute('business-2');
    if (!result.ok) throw new Error('expected ok');
    expect((await collect(result.value)).map((c) => c.id)).toEqual([
      'customer-business-2-1',
    ]);
  });
});

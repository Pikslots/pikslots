import {
  comparableCustomerPhone,
  normalizeCustomerEmail,
  Customer,
  CustomerAlreadyExistsError,
  CustomerContactValues,
  CustomerImport,
  CustomerNotFoundError,
  CustomerRepository,
  LatestBookingAnswers,
  err,
  FullName,
  InfrastructureError,
  ok,
  Result,
} from '@pikslots/domain';
import { CUSTOMER_TEST_DATA } from './customer.test.data';
import { CUSTOMER_IMPORT_TEST_DATA } from './customer.import.repository.fake.impl';

const lower = (value: string | null) => value?.toLowerCase() ?? null;

/** Mirrors the two partial unique contact indexes of the customers table. */
function collides(a: Customer, b: Customer): boolean {
  if (a.businessId !== b.businessId || b.isDeleted) return false;
  return (
    (a.additionalEmail !== null && a.additionalEmail === b.additionalEmail) ||
    (a.additionalPhone !== null && a.additionalPhone === b.additionalPhone)
  );
}
import { BOOKING_TEST_DATA } from '../../booking/repository/booking.test.data';
import { CLASS_SESSION_TEST_DATA } from '../../class-session/repository/class.session.test.data';
import {
  CLASS_SESSION_GUEST_ANSWERS,
  CLASS_SESSION_GUEST_REFS,
} from '../../class-session/repository/class.session.repository.fake.impl';

export class CustomerRepositoryTestImpl implements CustomerRepository {
  async findCustomerListByBusiness(businessId: string): Promise<
    Result<
      {
        id: string;
        fullName: FullName;
        profileImageUrl: string | null;
        email: string | null;
      }[],
      InfrastructureError
    >
  > {
    try {
      await Promise.resolve('');

      const customerFound = CUSTOMER_TEST_DATA.filter(
        (item) => item.businessId === businessId && item.isDeleted === false,
      );
      return ok(
        customerFound.map((customer) => ({
          id: customer.id,
          fullName: {
            firstName: customer.name.firstName,
            lastName: customer.name.lastName,
          },
          email: customer.email,
          profileImageUrl: customer.profileImageUrl,
        })),
      );
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to find customers by business',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async save(
    customer: Customer,
  ): Promise<Result<void, CustomerAlreadyExistsError | InfrastructureError>> {
    try {
      await Promise.resolve('');
      const customerFound = CUSTOMER_TEST_DATA.find(
        (item) => item.id === customer.id && item.isDeleted === false,
      );
      if (customerFound) {
        return err<CustomerAlreadyExistsError>({
          kind: 'customer_already_exists',
          message: `Customer with id ${customer.id} already exists`,
          timestamp: new Date(),
          email: customerFound.email ?? '',
          businessId: customerFound.businessId,
        });
      }
      CUSTOMER_TEST_DATA.push(customer);
      return ok(undefined);
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to save customer',
        timestamp: new Date(),
        cause,
      });
    }
  }
  async findById(
    id: string,
  ): Promise<
    Result<Customer | null, CustomerNotFoundError | InfrastructureError>
  > {
    await Promise.resolve();

    const customer = CUSTOMER_TEST_DATA.find(
      (customer) => customer.id === id && customer.isDeleted === false,
    );

    return ok(customer ?? null);
  }

  async findAllByBusiness(
    businessId: string,
  ): Promise<Result<Customer[], InfrastructureError>> {
    await Promise.resolve();

    const customers = CUSTOMER_TEST_DATA.filter(
      (customer) =>
        customer.businessId === businessId && customer.isDeleted === false,
    );

    return ok(customers);
  }
  async *streamAllByBusiness(businessId: string): AsyncIterable<Customer> {
    await Promise.resolve();
    for (const customer of [...CUSTOMER_TEST_DATA].sort((a, b) =>
      a.id.localeCompare(b.id),
    )) {
      if (customer.businessId === businessId && !customer.isDeleted)
        yield customer;
    }
  }

  async findContactConflicts(
    businessId: string,
    values: CustomerContactValues,
    excludeCustomerId?: string,
  ): Promise<Result<CustomerContactValues, InfrastructureError>> {
    await Promise.resolve();
    const active = CUSTOMER_TEST_DATA.filter(
      (c) =>
        c.businessId === businessId &&
        !c.isDeleted &&
        c.id !== excludeCustomerId,
    );
    const existing = (pick: (c: Customer) => string | null) =>
      new Set(active.map(pick).filter((v): v is string => v !== null));

    const emails = existing((c) => lower(c.email));
    const additionalEmails = existing((c) => lower(c.additionalEmail));
    const primaryPhones = existing((c) => c.primaryPhone);
    const additionalPhones = existing((c) => c.additionalPhone);

    return ok({
      emails: values.emails.filter((v) => emails.has(v)),
      additionalEmails: values.additionalEmails.filter((v) =>
        additionalEmails.has(v),
      ),
      primaryPhones: values.primaryPhones.filter((v) => primaryPhones.has(v)),
      additionalPhones: values.additionalPhones.filter((v) =>
        additionalPhones.has(v),
      ),
    });
  }

  async saveImportChunk(
    customers: Customer[],
    progress: (insertedIds: Set<string>) => CustomerImport,
  ): Promise<Result<CustomerImport, InfrastructureError>> {
    await Promise.resolve();
    const inserted = new Set<string>();
    for (const customer of customers) {
      if (CUSTOMER_TEST_DATA.some((existing) => collides(customer, existing)))
        continue;
      CUSTOMER_TEST_DATA.push(customer);
      inserted.add(customer.id);
    }

    const customerImport = progress(inserted);
    const index = CUSTOMER_IMPORT_TEST_DATA.findIndex(
      (item) => item.id === customerImport.id,
    );
    if (index !== -1) CUSTOMER_IMPORT_TEST_DATA[index] = customerImport;
    return ok(customerImport);
  }

  async update(
    customer: Customer,
  ): Promise<
    Result<
      void,
      CustomerNotFoundError | CustomerAlreadyExistsError | InfrastructureError
    >
  > {
    await Promise.resolve();

    const index = CUSTOMER_TEST_DATA.findIndex(
      (item) => item.id === customer.id && item.isDeleted === false,
    );

    if (index === -1) {
      return err<CustomerNotFoundError>({
        kind: 'customer_not_found',
        by: 'id',
        value: customer.id,
        message: `Customer not found against ${customer.id}`,
        timestamp: new Date(),
      });
    }

    const duplicate = CUSTOMER_TEST_DATA.find(
      (item) =>
        item.id !== customer.id &&
        !customer.isDeleted &&
        collides(customer, item),
    );

    if (duplicate) {
      return err<CustomerAlreadyExistsError>({
        kind: 'customer_already_exists',
        message: 'A customer with this email already exists for this business',
        timestamp: new Date(),
        email: customer.email ?? '',
        businessId: customer.businessId,
      });
    }

    CUSTOMER_TEST_DATA[index] = customer;

    return ok(undefined);
  }
  async delete(
    id: string,
  ): Promise<Result<void, CustomerNotFoundError | InfrastructureError>> {
    await Promise.resolve();

    const index = CUSTOMER_TEST_DATA.findIndex(
      (customer) => customer.id === id,
    );

    if (index === -1) {
      return err<CustomerNotFoundError>({
        kind: 'customer_not_found',
        by: 'id',
        value: id,
        message: `Customer not found against ${id}`,
        timestamp: new Date(),
      });
    }

    CUSTOMER_TEST_DATA.splice(index, 1);

    return ok(undefined);
  }
  async debounceCustomerSearchByBusiness(
    businessId: string,
    searchString: string,
  ): Promise<
    Result<
      | {
          id: string;
          fullName: FullName;
          profileImageUrl: string | null;
          email: string | null;
        }[]
      | null,
      InfrastructureError
    >
  > {
    try {
      await Promise.resolve('');

      const customersFound = CUSTOMER_TEST_DATA.filter(
        (item) =>
          item.businessId === businessId &&
          item.isDeleted === false &&
          (item.name.firstName
            .toLowerCase()
            .includes(searchString.toLowerCase()) ||
            item.name.lastName
              .toLowerCase()
              .includes(searchString.toLowerCase())),
      );

      if (customersFound.length === 0) return ok(null);

      return ok(
        customersFound.map((customer) => ({
          id: customer.id,
          fullName: {
            firstName: customer.name.firstName,
            lastName: customer.name.lastName,
          },
          email: customer.email,
          profileImageUrl: customer.profileImageUrl,
        })),
      );
    } catch (cause) {
      return err<InfrastructureError>({
        kind: 'infrastructure',
        message: 'Failed to search customers by business',
        timestamp: new Date(),
        cause,
      });
    }
  }

  async existsByEmail(
    email: string,
    businessId: string,
  ): Promise<Result<boolean, InfrastructureError>> {
    await Promise.resolve();

    const exists = CUSTOMER_TEST_DATA.some(
      (customer) =>
        customer.email === email &&
        customer.businessId === businessId &&
        customer.isDeleted === false,
    );

    return ok(exists);
  }

  async findByEmailAndPhone(
    businessId: string,
    email: string | null,
    phone: string | null,
  ): Promise<Result<Customer | null, InfrastructureError>> {
    await Promise.resolve();
    const emailToMatch = normalizeCustomerEmail(email);
    const phoneToMatch = comparableCustomerPhone(phone);
    if (!emailToMatch && !phoneToMatch) return ok(null);

    const customer =
      CUSTOMER_TEST_DATA.find(
        (item) =>
          item.businessId === businessId &&
          item.isDeleted === false &&
          normalizeCustomerEmail(item.email) === emailToMatch &&
          comparableCustomerPhone(item.primaryPhone) === phoneToMatch,
      ) ?? null;

    return ok(customer);
  }

  async findLatestBookingAnswers(
    customerId: string,
  ): Promise<Result<LatestBookingAnswers | null, InfrastructureError>> {
    await Promise.resolve();
    type Candidate = LatestBookingAnswers & { bookedAt: Date };
    const candidates: Candidate[] = [];

    for (const booking of BOOKING_TEST_DATA) {
      if (booking.customerId !== customerId || booking.isDeleted) continue;
      if (booking.customFieldAnswers.length === 0) continue;
      candidates.push({
        bookingRef: booking.bookingId,
        title: booking.serviceSnapshot.title,
        startTime: booking.bookingStartTime,
        answers: [...booking.customFieldAnswers],
        bookedAt: booking.createdAt,
      });
    }

    // The fake has no seat timestamps, so a seat counts as booked when its session last changed.
    for (const session of CLASS_SESSION_TEST_DATA) {
      if (session.isDeleted) continue;
      const key = `${session.id}:${customerId}`;
      const answers = CLASS_SESSION_GUEST_ANSWERS.get(key);
      if (!answers?.length) continue;
      candidates.push({
        bookingRef: CLASS_SESSION_GUEST_REFS.get(key) ?? session.id,
        title: session.title,
        startTime: session.startTime,
        answers: [...answers],
        bookedAt: session.updatedAt,
      });
    }

    if (candidates.length === 0) return ok(null);
    const { bookedAt: _bookedAt, ...latest } = candidates.reduce((a, b) =>
      b.bookedAt > a.bookedAt ? b : a,
    );
    return ok(latest);
  }
}

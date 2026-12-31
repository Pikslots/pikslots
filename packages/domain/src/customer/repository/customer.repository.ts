import type { Result } from '../../shared/result';
import type { FullName, InfrastructureError } from '../../shared';
import type { CustomerAlreadyExistsError, CustomerNotFoundError } from '../errors';
import type { Customer } from '../customer.entity';
import type { CustomFieldAnswer } from '../../business/value-objects/booking.vo';
import type { CustomerImport } from '../customer.import.entity';

/** The custom field answers of a customer's most recently made booking that has any. */
export interface LatestBookingAnswers {
  /** The booking reference of the appointment, or of the guest's seat on a class session. */
  bookingRef: string;
  /** The service or class title at booking time. */
  title: string;
  /** When the appointment or class session starts, ISO 8601 UTC. */
  startTime: string;
  answers: CustomFieldAnswer[];
}

/**
 * Contact values that are unique per business (one partial unique index each),
 * compared column by column. Emails are lower-cased.
 */
export interface CustomerContactValues {
  emails: string[];
  additionalEmails: string[];
  primaryPhones: string[];
  additionalPhones: string[];
}

export interface CustomerRepository {
  save(customer: Customer): Promise<Result<void, CustomerAlreadyExistsError | InfrastructureError>>;
  findById(
    id: string,
  ): Promise<Result<Customer | null, CustomerNotFoundError | InfrastructureError>>;
  findAllByBusiness(businessId: string): Promise<Result<Customer[], InfrastructureError>>;
  /**
   * The business's active customers, read page by page so a large business
   * never sits in memory at once. Iteration throws on a database failure.
   */
  streamAllByBusiness(businessId: string): AsyncIterable<Customer>;
  /** Which of the given values already belong to an active customer of the business. */
  findContactConflicts(
    businessId: string,
    values: CustomerContactValues,
    excludeCustomerId?: string, // the customer being edited, whose own values are no conflict
  ): Promise<Result<CustomerContactValues, InfrastructureError>>;
  /**
   * Inserts one import chunk and saves the import's progress in the same
   * transaction. A customer that collides with a unique contact (a concurrent
   * insert) is left out instead of failing the chunk. `progress` receives the
   * ids that were inserted and returns the import to save.
   */
  saveImportChunk(
    customers: Customer[],
    progress: (insertedIds: Set<string>) => CustomerImport,
  ): Promise<Result<CustomerImport, InfrastructureError>>;
  debounceCustomerSearchByBusiness(
    businessId: string,
    searchString: string,
  ): Promise<
    Result<
      | { id: string; fullName: FullName; profileImageUrl: string | null; email: string | null }[]
      | null,
      InfrastructureError
    >
  >;
  findCustomerListByBusiness(
    businessId: string,
  ): Promise<
    Result<
      { id: string; fullName: FullName; profileImageUrl: string | null; email: string | null }[],
      InfrastructureError
    >
  >;
  update(
    customer: Customer,
  ): Promise<
    Result<void, CustomerNotFoundError | CustomerAlreadyExistsError | InfrastructureError>
  >; // CustomerAlreadyExistsError when the new email or phone belongs to another customer of the business
  delete(id: string): Promise<Result<void, CustomerNotFoundError | InfrastructureError>>;
  existsByEmail(email: string, businessId: string): Promise<Result<boolean, InfrastructureError>>;
  /**
   * The customer a booking page visitor is, if they have been here before: the
   * oldest active customer of the business whose email and phone are both the
   * ones given. An email or phone that was left out (null) only matches a
   * customer who has none. Emails are compared in lower case and phones by
   * their digits; the name plays no part. With neither, there is no match.
   */
  findByEmailAndPhone(
    businessId: string,
    email: string | null,
    phone: string | null,
  ): Promise<Result<Customer | null, InfrastructureError>>;
  /**
   * The answers from the customer's most recently made booking, appointment or
   * class seat, that has custom field answers. Null when there is none.
   */
  findLatestBookingAnswers(
    customerId: string,
  ): Promise<Result<LatestBookingAnswers | null, InfrastructureError>>;
}

export const ICustomerRepository = Symbol('ICustomerRepository');

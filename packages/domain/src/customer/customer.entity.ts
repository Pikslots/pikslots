// ── Props ─────────────────────────────────────────────────────────────────────

import type { FullName } from '../shared';
import type { UserRole } from '../user';
import type { CustomerLinks } from './value-objects/customer.links.vo';

/**
 * How a customer's email is saved and compared: trimmed and in lower case, so
 * `Cara@Example.com` and `cara@example.com` are one address. Empty becomes null.
 */
export function normalizeCustomerEmail(email: string | null | undefined): string | null {
  return email?.trim().toLowerCase() || null;
}

/**
 * A phone number reduced to what identifies it: its digits, and a leading `+`.
 * `+1 (555) 010-0100` and `+15550100100` compare equal. Empty becomes null.
 * Only for comparing; the number is saved as it was typed.
 */
export function comparableCustomerPhone(phone: string | null | undefined): string | null {
  const trimmed = phone?.trim() ?? '';
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return null;
  return trimmed.startsWith('+') ? `+${digits}` : digits;
}

export interface CustomerProps {
  readonly id: string;
  readonly name: FullName;
  readonly profileImageUrl: string | null;
  readonly email: string | null;
  readonly additionalEmail: string | null;
  readonly primaryPhone: string | null;
  readonly additionalPhone: string | null;
  readonly company: string | null;
  readonly country: string | null;
  readonly address: string | null;
  readonly city: string | null;
  readonly state: string | null;
  readonly zipCode: string | null;
  readonly notes: string | null;
  readonly customerSocialLinks: CustomerLinks;
  readonly additionalFields: Record<string, string> | null;
  readonly businessId: string;

  // audit
  readonly createdAt: Date;
  readonly createdBy: string;
  readonly updatedAt: Date;
  readonly updatedBy: string;
  readonly deletedAt: Date | null;
  readonly deletedBy: string | null;
  readonly isDeleted: boolean;
}

// ── Create input ──────────────────────────────────────────────────────────────

export interface CreateCustomerInput {
  id: string;
  name: FullName;
  email: string | null;
  additionalEmail: string | null;
  primaryPhone: string | null;
  additionalPhone: string | null;
  company: string | null;
  country: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  zipCode: string | null;
  notes: string | null;
  customerSocialLinks: CustomerLinks;
  additionalFields: Record<string, string> | null;
  profileImageUrl: string | null;
  businessId: string;
  createdBy: string;
}

// ── Entity ────────────────────────────────────────────────────────────────────

export class Customer {
  private readonly props: CustomerProps;

  private constructor(props: CustomerProps) {
    this.props = props;
  }

  /**
   * Creates a brand-new Customer with audit defaults applied.
   * Use this in application use-cases, never for rehydrating persisted data.
   */
  static create(input: CreateCustomerInput): Customer {
    const now = new Date();
    return new Customer({
      id: input.id,
      name: input.name,
      email: normalizeCustomerEmail(input.email),
      additionalEmail: normalizeCustomerEmail(input.additionalEmail),
      primaryPhone: input.primaryPhone,
      additionalPhone: input.additionalPhone,
      company: input.company,
      country: input.country,
      address: input.address,
      city: input.city,
      state: input.state,
      zipCode: input.zipCode,
      notes: input.notes,
      customerSocialLinks: input.customerSocialLinks,
      additionalFields: input.additionalFields,
      profileImageUrl: input.profileImageUrl,
      businessId: input.businessId,
      createdAt: now,
      createdBy: input.createdBy,
      updatedAt: now,
      updatedBy: input.createdBy,
      deletedAt: null,
      deletedBy: null,
      isDeleted: false,
    });
  }

  /**
   * Reconstitutes a Customer from already-validated data (e.g. a database row).
   * Never call with raw untrusted input.
   */
  static reconstitute(props: CustomerProps): Customer {
    return new Customer(props);
  }

  // ── Business rules ──────────────────────────────────────────────────────────

  static canRegisterCustomer(callerRole: UserRole, isPartOfSameBusiness: boolean): boolean {
    if (callerRole === 'Platform Owner') return true;
    if (
      (callerRole === 'Business Owner' ||
        callerRole === 'Admin' ||
        callerRole === 'Enhanced' ||
        callerRole === 'Standard') &&
      isPartOfSameBusiness
    )
      return true;
    return false;
  }

  static canEditCustomer(callerRole: UserRole, isPartOfSameBusiness: boolean): boolean {
    if (callerRole === 'Platform Owner') return true;
    if (
      (callerRole === 'Business Owner' ||
        callerRole === 'Admin' ||
        callerRole === 'Enhanced' ||
        callerRole === 'Standard') &&
      isPartOfSameBusiness
    )
      return true;
    return false;
  }

  static canViewCustomer(callerRole: UserRole, isPartOfSameBusiness: boolean): boolean {
    if (callerRole === 'Platform Owner') return true;
    if (
      (callerRole === 'Business Owner' ||
        callerRole === 'Admin' ||
        callerRole === 'Enhanced' ||
        callerRole === 'Standard') &&
      isPartOfSameBusiness
    )
      return true;
    return false;
  }

  /**
   * Bulk CSV import and export of a business's customers. Restricted to owners because an
   * export hands over every customer's contact details at once.
   */
  static canImportExportCustomers(callerRole: UserRole, isPartOfSameBusiness: boolean): boolean {
    if (callerRole === 'Platform Owner') return true;
    return callerRole === 'Business Owner' && isPartOfSameBusiness;
  }

  static canDeleteCustomer(callerRole: UserRole, isPartOfSameBusiness: boolean): boolean {
    if (callerRole === 'Platform Owner') return true;
    if ((callerRole === 'Business Owner' || callerRole === 'Admin') && isPartOfSameBusiness)
      return true;
    return false;
  }

  static canUpdateProfileImage(callerRole: UserRole, isPartOfSameBusiness: boolean) {
    if (callerRole === 'Platform Owner') return true;
    if (
      (callerRole === 'Business Owner' ||
        callerRole === 'Admin' ||
        callerRole === 'Enhanced' ||
        callerRole === 'Standard') &&
      isPartOfSameBusiness
    )
      return true;
    return false;
  }

  // ── Mutation methods ────────────────────────────────────────────────────────

  updateProfileImageUrl(profileImageUrl: string) {
    return new Customer({ ...this.props, profileImageUrl });
  }

  withAdditionalFields(fields: Record<string, string> | null, updatedBy: string): Customer {
    return new Customer({
      ...this.props,
      additionalFields: fields,
      updatedAt: new Date(),
      updatedBy,
    });
  }

  update(input: {
    name: FullName;
    email: string | null;
    additionalEmail: string | null;
    primaryPhone: string | null;
    additionalPhone: string | null;
    company: string | null;
    country: string | null;
    address: string | null;
    city: string | null;
    state: string | null;
    zipCode: string | null;
    notes: string | null;
    customerSocialLinks: CustomerLinks;
    profileImageUrl: string | null;
    updatedBy: string;
  }): Customer {
    return new Customer({
      ...this.props,
      name: input.name,
      email: normalizeCustomerEmail(input.email),
      additionalEmail: normalizeCustomerEmail(input.additionalEmail),
      primaryPhone: input.primaryPhone,
      additionalPhone: input.additionalPhone,
      company: input.company,
      country: input.country,
      address: input.address,
      city: input.city,
      state: input.state,
      zipCode: input.zipCode,
      notes: input.notes,
      customerSocialLinks: input.customerSocialLinks,
      profileImageUrl: input.profileImageUrl,
      updatedAt: new Date(),
      updatedBy: input.updatedBy,
    });
  }

  softDelete(deletedBy: string): Customer {
    return new Customer({
      ...this.props,
      isDeleted: true,
      deletedAt: new Date(),
      deletedBy,
      updatedAt: new Date(),
      updatedBy: deletedBy,
    });
  }

  // ── Snapshot ─────────────────────────────────────────────────────────────────

  toProps(): CustomerProps {
    return this.props;
  }

  // ── Identity ────────────────────────────────────────────────────────────────

  get id(): string {
    return this.props.id;
  }

  equals(other: Customer): boolean {
    return this.props.id === other.props.id;
  }

  // ── Core fields ─────────────────────────────────────────────────────────────

  get name(): FullName {
    return this.props.name;
  }
  get email(): string | null {
    return this.props.email;
  }
  get additionalEmail(): string | null {
    return this.props.additionalEmail;
  }
  get primaryPhone(): string | null {
    return this.props.primaryPhone;
  }
  get additionalPhone(): string | null {
    return this.props.additionalPhone;
  }
  get company(): string | null {
    return this.props.company;
  }
  get country(): string | null {
    return this.props.country;
  }
  get address(): string | null {
    return this.props.address;
  }
  get city(): string | null {
    return this.props.city;
  }
  get state(): string | null {
    return this.props.state;
  }
  get zipCode(): string | null {
    return this.props.zipCode;
  }
  get customerSocialLinks(): CustomerLinks {
    return this.props.customerSocialLinks;
  }
  get additionalFields(): Record<string, string> | null {
    return this.props.additionalFields;
  }
  get profileImageUrl(): string | null {
    return this.props.profileImageUrl;
  }
  get notes(): string | null {
    return this.props.notes;
  }
  get businessId(): string {
    return this.props.businessId;
  }

  // ── Audit fields ─────────────────────────────────────────────────────────────

  get createdAt(): Date {
    return this.props.createdAt;
  }
  get createdBy(): string {
    return this.props.createdBy;
  }
  get updatedAt(): Date {
    return this.props.updatedAt;
  }
  get updatedBy(): string {
    return this.props.updatedBy;
  }
  get deletedAt(): Date | null {
    return this.props.deletedAt;
  }
  get deletedBy(): string | null {
    return this.props.deletedBy;
  }
  get isDeleted(): boolean {
    return this.props.isDeleted;
  }
}

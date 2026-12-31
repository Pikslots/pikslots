import type { CustomerProps } from '@pikslots/domain';
import {
  CUSTOMER_CSV_COLUMNS,
  CUSTOMER_CSV_SOCIAL_COLUMNS,
} from '@pikslots/shared';
import { toCsv, toCsvRow, type CsvValue } from '../../../shared/csv/csv.util';

export { CUSTOMER_CSV_COLUMNS };

export type CustomerCsvSource = Pick<
  CustomerProps,
  | 'id'
  | 'name'
  | 'email'
  | 'additionalEmail'
  | 'primaryPhone'
  | 'additionalPhone'
  | 'company'
  | 'address'
  | 'city'
  | 'state'
  | 'zipCode'
  | 'country'
  | 'notes'
  | 'customerSocialLinks'
  | 'additionalFields'
  | 'createdAt'
>;

/**
 * Social links are saved with two key casings: the admin dialogs use
 * lowercase keys ('instagram'), public booking uses the platform names
 * ('Instagram'). Read either, preferring a non-empty value.
 */
function socialLink(
  links: Record<string, string> | null | undefined,
  platform: string,
): string {
  if (!links) return '';
  const wanted = platform.toLowerCase();
  for (const [key, value] of Object.entries(links)) {
    if (key.toLowerCase() === wanted && value) return value;
  }
  return '';
}

function additionalFieldsCell(fields: Record<string, string> | null): string {
  if (!fields || Object.keys(fields).length === 0) return '';
  return JSON.stringify(fields);
}

/** Cells in CUSTOMER_CSV_COLUMNS order. */
export function toCustomerCsvValues(customer: CustomerCsvSource): CsvValue[] {
  return [
    customer.id,
    customer.name.firstName,
    customer.name.lastName,
    customer.email,
    customer.additionalEmail,
    customer.primaryPhone,
    customer.additionalPhone,
    customer.company,
    customer.address,
    customer.city,
    customer.state,
    customer.zipCode,
    customer.country,
    customer.notes,
    ...CUSTOMER_CSV_SOCIAL_COLUMNS.map((platform) =>
      socialLink(customer.customerSocialLinks, platform),
    ),
    additionalFieldsCell(customer.additionalFields),
    customer.createdAt.toISOString(),
  ];
}

export const CUSTOMER_CSV_HEADER_LINE = toCsvRow(CUSTOMER_CSV_COLUMNS);

export function toCustomerCsvLine(customer: CustomerCsvSource): string {
  return toCsvRow(toCustomerCsvValues(customer));
}

export function toCustomersCsv(customers: CustomerCsvSource[]): string {
  return toCsv(CUSTOMER_CSV_COLUMNS, customers.map(toCustomerCsvValues));
}

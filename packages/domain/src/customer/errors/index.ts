import type { ErrorShape } from '../../shared';

/** No customer was found for the given lookup value.
 * @example { kind: 'customer_not_found', message: 'Customer not found by id', timestamp, by: 'id', value: 'cus_01j...' }
 */
export type CustomerNotFoundError = ErrorShape & {
  kind: 'customer_not_found';
  by: 'id' | 'email';
  value: string;
};

/** A customer with the same email or phone already exists for this business.
 * @example { kind: 'customer_already_exists', message: 'A customer with this email already exists', timestamp, email: 'foo@bar.com', businessId: 'biz_01j...' }
 */
export type CustomerAlreadyExistsError = ErrorShape & {
  kind: 'customer_already_exists';
  email: string;
  businessId: string;
};

/** No customer import exists with this id. */
export type CustomerImportNotFoundError = ErrorShape & {
  kind: 'customer_import_not_found';
  id: string;
};

/** The business already has an import being uploaded, queued or processed. */
export type CustomerImportAlreadyActiveError = ErrorShape & {
  kind: 'customer_import_already_active';
  importId: string;
};

/** The import is not in a state that allows this action, e.g. starting it twice. */
export type CustomerImportInvalidStateError = ErrorShape & {
  kind: 'customer_import_invalid_state';
};

/** The uploaded file is missing, too large, or not a CSV. */
export type CustomerImportFileInvalidError = ErrorShape & {
  kind: 'customer_import_file_invalid';
};

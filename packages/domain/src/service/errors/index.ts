import type { ErrorShape } from '../../shared';

/** A service with the same title already exists for this business.
 * @example { kind: 'service_already_exists', message: "A service titled 'Haircut' already exists for this business", timestamp, title: 'Haircut', businessId: 'biz_01j...' }
 */
export type ServiceAlreadyExistsError = ErrorShape & {
  kind: 'service_already_exists';
  title: string;
  businessId: string;
};

/** No service was found for the given lookup value.
 * @example { kind: 'service_not_found', message: 'Service not found by id', timestamp, by: 'id', value: 'svc_01j...' }
 */
export type ServiceNotFoundError = ErrorShape & {
  kind: 'service_not_found';
  by: 'id' | 'businessId';
  value: string;
};

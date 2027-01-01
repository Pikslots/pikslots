import type { Result } from '../../shared/result';
import type { InfrastructureError } from '../../shared';
import type { ServiceAlreadyExistsError, ServiceNotFoundError } from '../errors';
import type { Service } from '../service.entity';

export interface ServiceRepository {
  save(service: Service): Promise<Result<void, ServiceAlreadyExistsError | InfrastructureError>>;
  findById(id: string): Promise<Result<Service | null, ServiceNotFoundError | InfrastructureError>>;
  findAllByBusiness(businessId: string): Promise<Result<Service[], InfrastructureError>>;
  update(
    service: Service,
  ): Promise<Result<void, ServiceNotFoundError | ServiceAlreadyExistsError | InfrastructureError>>;
  existsByTitle(title: string, businessId: string): Promise<Result<boolean, InfrastructureError>>;
  allBelongToBusiness(
    ids: string[],
    businessId: string,
  ): Promise<Result<boolean, InfrastructureError>>; // true when every id is a live record of that business
  /**
   * Soft-deletes the service, so its past bookings keep pointing at it, and
   * removes its team member and group assignments.
   */
  delete(
    id: string,
    deletedBy: string,
  ): Promise<Result<void, ServiceNotFoundError | InfrastructureError>>;
}

export const IServiceRepository = Symbol('IServiceRepository');

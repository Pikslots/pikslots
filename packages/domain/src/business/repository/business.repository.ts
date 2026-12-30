import type { Result } from '../../shared/result';
import type { InfrastructureError } from '../../shared';
import type { BusinessAlreadyExistsError, BusinessNotFoundError } from '../errors';
import type { Business } from '../business.entity';

export interface BusinessRepository {
  save(business: Business): Promise<Result<void, BusinessAlreadyExistsError | InfrastructureError>>;
  findById(
    id: string,
  ): Promise<Result<Business | null, BusinessNotFoundError | InfrastructureError>>;
  findBySlug(
    slug: string,
  ): Promise<Result<Business | null, BusinessNotFoundError | InfrastructureError>>;
  findByOwnerId(
    ownerId: string,
  ): Promise<Result<Business | null, BusinessNotFoundError | InfrastructureError>>;
  update(
    business: Business,
  ): Promise<
    Result<void, BusinessNotFoundError | BusinessAlreadyExistsError | InfrastructureError>
  >;
  existsBySlug(slug: string): Promise<Result<boolean, InfrastructureError>>;
  findAll(): Promise<Result<Business[], InfrastructureError>>;
  doesCustomerBelongToBusiness(
    customerId: string,
    businessId: string,
  ): Promise<Result<boolean, InfrastructureError>>; // False for a deleted or unknown customer too.
  doesServiceBelongToBusiness(
    serviceId: string,
    businessId: string,
  ): Promise<Result<boolean, InfrastructureError>>; // False for a deleted or unknown service too.
  doesTeamMemberBelongToBusiness(
    userId: string,
    businessId: string,
  ): Promise<Result<boolean, InfrastructureError>>; // False for a deleted or unknown user too.
}

export const IBusinessRepository = Symbol('IBusinessRepository');

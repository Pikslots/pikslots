import {
  err,
  ok,
  type InfrastructureError,
  type Result,
  type ServiceNotFoundError,
  type ServiceRepository,
  type ServiceSnapshot,
} from '@pikslots/domain';
import { serviceNotInBusiness } from '../errors/booking.party.errors';

/**
 * The booking's copy of a service's details, taken from the service as it is
 * now, so editing the service later never rewrites bookings already made for
 * it. Used by register and edit. A deleted service or one of another business
 * is reported as not found.
 */
export async function snapshotOfService(
  serviceRepository: ServiceRepository,
  serviceId: string,
  businessId: string,
): Promise<
  Result<ServiceSnapshot, ServiceNotFoundError | InfrastructureError>
> {
  const found = await serviceRepository.findById(serviceId);
  if (!found.ok) return err(found.error);

  const service = found.value;
  if (!service || service.businessId !== businessId)
    return err(serviceNotInBusiness(serviceId));

  return ok({
    title: service.title,
    durationInMins: service.durationInMins,
    cost: service.cost,
    colorCode: service.colorCode,
  });
}

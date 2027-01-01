import { Inject, Injectable } from '@nestjs/common';
import {
  err,
  HasUpcomingBookingsError,
  IBookingRepository,
  InfrastructureError,
  IServiceRepository,
  ok,
  Result,
  Service,
  ServiceNotFoundError,
} from '@pikslots/domain';
import type {
  BookingRepository,
  DeleteServiceUseCase,
  ServiceRepository,
  UnauthorizedError,
} from '@pikslots/domain';
import { hasUpcomingBookings } from '../../booking/errors/has.upcoming.bookings.error';
import { SecurityContext } from '../../../shared/security/context/security.context';

const UNAUTHORIZED_ERROR: UnauthorizedError = {
  kind: 'unauthorized',
  message: 'Can not delete service : unauthorized!!!',
  timestamp: new Date(),
};

const SERVICE_NOT_FOUND_ERROR: ServiceNotFoundError = {
  kind: 'service_not_found',
  by: 'id',
  message: 'Failed to find the service',
  value: 'Failed to find the service',
  timestamp: new Date(),
};

@Injectable()
export class DeleteServiceUseCaseImpl implements DeleteServiceUseCase {
  constructor(
    @Inject(IServiceRepository)
    private readonly serviceRepository: ServiceRepository,
    @Inject(IBookingRepository)
    private readonly bookingRepository: BookingRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    id: string,
  ): Promise<
    Result<
      void,
      | ServiceNotFoundError
      | HasUpcomingBookingsError
      | UnauthorizedError
      | InfrastructureError
    >
  > {
    const serviceFound = await this.serviceRepository.findById(id);

    if (!serviceFound.ok) return err(serviceFound.error);

    if (!serviceFound.value) return err(SERVICE_NOT_FOUND_ERROR);

    const callerRole = this.securityContext.role;
    const callerBusinessId = this.securityContext.businessId;
    const isPartOfSameBusiness =
      callerBusinessId === serviceFound.value.businessId;

    if (!Service.canDeleteService(callerRole, isPartOfSameBusiness))
      return err(UNAUTHORIZED_ERROR);

    const upcoming = await this.bookingRepository.countUpcoming({
      businessId: serviceFound.value.businessId,
      by: 'service',
      id,
      now: new Date(),
    });
    if (!upcoming.ok) return err(upcoming.error);

    if (upcoming.value.bookings > 0)
      return err(hasUpcomingBookings('This service', upcoming.value));

    const deleteServiceResult = await this.serviceRepository.delete(
      id,
      this.securityContext.userId,
    );

    if (!deleteServiceResult.ok) return err(deleteServiceResult.error);

    return ok(deleteServiceResult.value);
  }
}

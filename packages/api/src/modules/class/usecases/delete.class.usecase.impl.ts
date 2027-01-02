import { Inject, Injectable } from '@nestjs/common';
import {
  Class,
  ClassNotFoundError,
  DeleteClassUseCase,
  err,
  HasUpcomingBookingsError,
  IBookingRepository,
  IClassRepository,
  InfrastructureError,
  ok,
  Result,
} from '@pikslots/domain';
import type {
  BookingRepository,
  ClassRepository,
  UnauthorizedError,
} from '@pikslots/domain';
import { hasUpcomingBookings } from '../../booking/errors/has.upcoming.bookings.error';
import { SecurityContext } from '../../../shared/security/context/security.context';

const UNAUTHORIZED_ERROR: UnauthorizedError = {
  kind: 'unauthorized',
  message: 'Can not delete class : unauthorized!!!',
  timestamp: new Date(),
};

const CLASS_NOT_FOUND_ERROR: ClassNotFoundError = {
  kind: 'class_not_found',
  by: 'id',
  message: `Class not found`,
  value: 'Class not found',
  timestamp: new Date(),
};

@Injectable()
export class DeleteClassUseCaseImpl implements DeleteClassUseCase {
  constructor(
    @Inject(IClassRepository)
    private readonly classRepository: ClassRepository,
    @Inject(IBookingRepository)
    private readonly bookingRepository: BookingRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    id: string,
  ): Promise<
    Result<
      void,
      | ClassNotFoundError
      | HasUpcomingBookingsError
      | UnauthorizedError
      | InfrastructureError
    >
  > {
    const classFound = await this.classRepository.findById(id);

    if (!classFound.ok) return err(classFound.error);

    if (!classFound.value) return err(CLASS_NOT_FOUND_ERROR);

    const callerRole = this.securityContext.role;
    const callerBusinessId = this.securityContext.businessId;
    const isPartOfSameBusiness =
      callerBusinessId === classFound.value.businessId;

    if (!Class.canDeleteClass(callerRole, isPartOfSameBusiness))
      return err(UNAUTHORIZED_ERROR);

    const upcoming = await this.bookingRepository.countUpcoming({
      businessId: classFound.value.businessId,
      by: 'class',
      id,
      now: new Date(),
    });
    if (!upcoming.ok) return err(upcoming.error);

    if (upcoming.value.classSessions > 0)
      return err(
        hasUpcomingBookings('This class', upcoming.value, 'Cancel them'),
      );

    const result = await this.classRepository.delete(id);

    if (!result.ok) return err(result.error);

    return ok(result.value);
  }
}

import { Inject, Injectable } from '@nestjs/common';
import {
  Customer,
  type BookingRepository,
  err,
  ok,
  FindBookingsByCustomerUseCase,
  IBookingRepository,
  InfrastructureError,
  Result,
  UnauthorizedError,
} from '@pikslots/domain';
import type { BookingProps } from '@pikslots/domain';
import { SecurityContext } from 'src/shared/security/context/security.context';

const UNAUTHORIZED_ERROR: UnauthorizedError = {
  kind: 'unauthorized',
  message: 'Access denied',
  timestamp: new Date(),
};

@Injectable()
export class FindBookingsByCustomerUseCaseImpl implements FindBookingsByCustomerUseCase {
  constructor(
    @Inject(IBookingRepository)
    private readonly bookingRepository: BookingRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    businessId: string,
    customerId: string,
  ): Promise<
    Result<
      Pick<
        BookingProps,
        | 'id'
        | 'bookingId'
        | 'bookingDate'
        | 'bookingStartTime'
        | 'bookingEndTime'
        | 'userId'
        | 'serviceSnapshot'
        | 'serviceId'
        | 'customerId'
        | 'label'
        | 'notes'
        | 'customFieldAnswers'
        | 'paymentStatus'
      >[],
      UnauthorizedError | InfrastructureError
    >
  > {
    const isPartOfSameBusiness = this.securityContext.businessId === businessId;

    if (
      !Customer.canViewCustomer(this.securityContext.role, isPartOfSameBusiness)
    )
      return err(UNAUTHORIZED_ERROR);

    const bookingFound =
      await this.bookingRepository.findAllByBusinessForCustomer(
        businessId,
        customerId,
      );

    if (!bookingFound.ok) return err(bookingFound.error);

    return ok(
      bookingFound.value.map((b) => ({
        id: b.id,
        bookingId: b.bookingId,
        bookingDate: b.bookingDate,
        bookingStartTime: b.bookingStartTime,
        bookingEndTime: b.bookingEndTime,
        userId: b.userId,
        serviceSnapshot: b.serviceSnapshot,
        serviceId: b.serviceId,
        customerId: b.customerId,
        label: b.label,
        notes: b.notes,
        customFieldAnswers: b.customFieldAnswers,
        paymentStatus: b.paymentStatus,
      })),
    );
  }
}

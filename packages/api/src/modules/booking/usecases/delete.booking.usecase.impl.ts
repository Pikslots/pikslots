import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable } from '@nestjs/common';
import {
  Booking,
  BookingNotFoundError,
  type BookingCustomerEvent,
  type BookingRepository,
  type BookingTeamEvent,
  DeleteBookingCommand,
  DeleteBookingUseCase,
  err,
  IBookingRepository,
  InfrastructureError,
  ok,
  Result,
  UnauthorizedError,
} from '@pikslots/domain';
import { Queue } from 'bullmq';
import { SecurityContext } from '../../../shared/security/context/security.context';
import {
  BOOKING_CUSTOMER_NOTIFICATION_QUEUE,
  BOOKING_TEAM_NOTIFICATION_QUEUE,
} from '../../../shared/queue/jobs/pikslot.events';
import {
  toBookingCustomerNotificationSnapshot,
  toBookingTeamNotificationSnapshot,
  type BookingCustomerNotificationJobData,
  type BookingTeamNotificationJobData,
} from '../../../shared/queue/jobs';

const UNAUTHORIZED_ERROR: UnauthorizedError = {
  kind: 'unauthorized',
  message: 'Cannot delete booking: unauthorized',
  timestamp: new Date(),
};

@Injectable()
export class DeleteBookingUseCaseImpl implements DeleteBookingUseCase {
  constructor(
    @Inject(IBookingRepository)
    private readonly bookingRepository: BookingRepository,
    private readonly securityContext: SecurityContext,
    @InjectQueue(BOOKING_TEAM_NOTIFICATION_QUEUE)
    private readonly teamNotificationQueue: Queue<
      BookingTeamNotificationJobData,
      void,
      BookingTeamEvent
    >,
    @InjectQueue(BOOKING_CUSTOMER_NOTIFICATION_QUEUE)
    private readonly customerNotificationQueue: Queue<
      BookingCustomerNotificationJobData,
      void,
      BookingCustomerEvent
    >,
  ) {}

  async execute(
    command: DeleteBookingCommand,
  ): Promise<
    Result<void, BookingNotFoundError | UnauthorizedError | InfrastructureError>
  > {
    const found = await this.bookingRepository.findById(command.id);
    if (!found.ok) return err(found.error);

    if (!found.value) {
      return err<BookingNotFoundError>({
        kind: 'booking_not_found',
        by: 'id',
        value: command.id,
        message: `Booking not found by id: ${command.id}`,
        timestamp: new Date(),
      });
    }
    const isSelf = this.securityContext.userId === found.value.userId;
    const callerRole = this.securityContext.role;
    const isPartOfSameBusiness =
      this.securityContext.businessId === found.value.businessId;

    if (!Booking.canDeleteBooking(callerRole, isPartOfSameBusiness, isSelf))
      return err(UNAUTHORIZED_ERROR);

    const softDeleted = found.value.softDelete(command.deletedBy);

    const saved = await this.bookingRepository.update(softDeleted);
    if (!saved.ok) return err(saved.error);

    // Deleting a booking that still held its time cancels it. One already
    // cancelled or a no-show is only tidied away, so nobody is told again.
    // The customer isn't told about one that has already started either:
    // nothing they were expecting is cancelled.
    if (found.value.blocksSlot()) {
      await this.notifyTeam(softDeleted);
      if (!found.value.hasStarted()) await this.notifyCustomer(softDeleted);
    }

    return ok(undefined);
  }

  private async notifyTeam(booking: Booking): Promise<void> {
    await this.teamNotificationQueue.add('booking_cancelled', {
      event: 'booking_cancelled',
      businessId: booking.businessId,
      actorUserId: this.securityContext.userId,
      booking: toBookingTeamNotificationSnapshot(booking),
    });
  }

  private async notifyCustomer(booking: Booking): Promise<void> {
    await this.customerNotificationQueue.add('booking_cancelled', {
      event: 'booking_cancelled',
      businessId: booking.businessId,
      actor: 'team',
      booking: toBookingCustomerNotificationSnapshot(booking),
    });
  }
}

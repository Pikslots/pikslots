import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable } from '@nestjs/common';
import {
  Booking,
  BookingNotFoundError,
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
import { SecurityContext } from 'src/shared/security/context/security.context';
import { BOOKING_TEAM_NOTIFICATION_QUEUE } from 'src/shared/queue/jobs/pikslot.events';
import {
  toBookingTeamNotificationSnapshot,
  type BookingTeamNotificationJobData,
} from 'src/shared/queue/jobs';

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

    await this.notifyTeam(softDeleted);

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
}

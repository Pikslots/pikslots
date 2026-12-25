import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable } from '@nestjs/common';
import {
  Booking,
  BookingConflictError,
  type BookingCustomerEvent,
  type BookingRepository,
  type BookingTeamEvent,
  err,
  IBookingRepository,
  InfrastructureError,
  ok,
  RegisterBookingCommand,
  RegisterBookingUseCase,
  Result,
  UnauthorizedError,
} from '@pikslots/domain';
import { Queue } from 'bullmq';
import { SecurityContext } from 'src/shared/security/context/security.context';
import {
  BOOKING_CUSTOMER_NOTIFICATION_QUEUE,
  BOOKING_TEAM_NOTIFICATION_QUEUE,
} from 'src/shared/queue/jobs/pikslot.events';
import {
  toBookingCustomerNotificationSnapshot,
  toBookingTeamNotificationSnapshot,
  type BookingCustomerNotificationJobData,
  type BookingTeamNotificationJobData,
} from 'src/shared/queue/jobs';
import { v7 as uuidv7 } from 'uuid';

const UNAUTHORIZED_ERROR: UnauthorizedError = {
  kind: 'unauthorized',
  message: 'Cannot create booking: unauthorized',
  timestamp: new Date(),
};

@Injectable()
export class RegisterBookingUseCaseImpl implements RegisterBookingUseCase {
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
    command: RegisterBookingCommand,
  ): Promise<
    Result<
      Booking,
      BookingConflictError | UnauthorizedError | InfrastructureError
    >
  > {
    const callerBusinessId = this.securityContext.businessId;
    const callerUserId = this.securityContext.userId;
    const callerRole = this.securityContext.role;
    const isPartOfSameBusiness = callerBusinessId === command.businessId;
    const isSelf = callerUserId === command.userId; // booking for self

    if (!Booking.canRegisterBooking(callerRole, isPartOfSameBusiness, isSelf))
      return err(UNAUTHORIZED_ERROR);

    const conflict = await this.bookingRepository.hasConflict(
      command.businessId,
      command.userId,
      command.bookingStartTime,
      command.bookingEndTime,
    );

    if (!conflict.ok) return err(conflict.error);

    if (conflict.value) {
      return err<BookingConflictError>({
        kind: 'booking_conflict',
        message: 'This team member already has a booking or class at this time',
        timestamp: new Date(),
        startTime: command.bookingStartTime,
        endTime: command.bookingEndTime,
      });
    }

    const id = uuidv7();

    const booking = Booking.create({
      id,
      bookingId: Booking.createUniqueBookingId(id),
      bookingDate: command.bookingDate,
      bookingStartTime: command.bookingStartTime,
      bookingEndTime: command.bookingEndTime,
      businessId: command.businessId,
      serviceId: command.serviceId,
      userId: command.userId,
      serviceSnapshot: command.serviceSnapshot,
      customerId: command.customerId,
      createdBy: command.createdBy,
      label: command.label ?? null,
      notes: command.notes ?? null,
    });

    const saved = await this.bookingRepository.save(booking);
    if (!saved.ok) return err(saved.error);

    await this.notifyCustomer(booking);

    await this.notifyTeam(booking);

    return ok(booking);
  }

  private async notifyTeam(booking: Booking): Promise<void> {
    await this.teamNotificationQueue.add('booking_created', {
      event: 'booking_created',
      businessId: booking.businessId,
      actorUserId: this.securityContext.userId,
      booking: toBookingTeamNotificationSnapshot(booking),
    });
  }

  /** Only bookings made as confirmed get a confirmation; the worker checks the business's switch. */
  private async notifyCustomer(booking: Booking): Promise<void> {
    if (booking.label?.toLowerCase() !== 'confirmed') return;

    await this.customerNotificationQueue.add('booking_created', {
      event: 'booking_created',
      businessId: booking.businessId,
      booking: toBookingCustomerNotificationSnapshot(booking),
    });
  }
}

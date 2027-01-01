import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable } from '@nestjs/common';
import {
  Booking,
  BookingConflictError,
  type BookingStatusNotAllowedError,
  type BookingCustomerEvent,
  type BookingRepository,
  type BookingTeamEvent,
  type BusinessRepository,
  type CustomerNotFoundError,
  err,
  IBookingRepository,
  IBusinessRepository,
  InfrastructureError,
  IServiceRepository,
  ok,
  RegisterBookingCommand,
  RegisterBookingUseCase,
  Result,
  type ServiceNotFoundError,
  type ServiceRepository,
  type TeamMemberUnavailableError,
  type TeamMemberUnavailableReason,
  UnauthorizedError,
  type UserNotFoundError,
  type ValidationError,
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
import { v7 as uuidv7 } from 'uuid';
import { bookingStatusNotAllowed } from '../errors/booking.status.errors';
import {
  customerNotInBusiness,
  teamMemberNotInBusiness,
} from '../errors/booking.party.errors';
import { bookingTimeNotAllowed } from '../errors/booking.time.errors';
import { snapshotOfService } from './booking.service.snapshot';
import {
  TeamMemberAvailabilityService,
  teamMemberUnavailable,
} from '../../user/services/team.member.availability.service';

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
    @Inject(IBusinessRepository)
    private readonly businessRepository: BusinessRepository,
    @Inject(IServiceRepository)
    private readonly serviceRepository: ServiceRepository,
    private readonly securityContext: SecurityContext,
    private readonly teamMemberAvailability: TeamMemberAvailabilityService,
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
      | BookingConflictError
      | TeamMemberUnavailableError
      | BookingStatusNotAllowedError
      | CustomerNotFoundError
      | ServiceNotFoundError
      | UserNotFoundError
      | UnauthorizedError
      | ValidationError
      | InfrastructureError
    >
  > {
    const callerBusinessId = this.securityContext.businessId;
    const callerUserId = this.securityContext.userId;
    const callerRole = this.securityContext.role;
    const isPartOfSameBusiness = callerBusinessId === command.businessId;
    const isSelf = callerUserId === command.userId; // booking for self

    if (!Booking.canRegisterBooking(callerRole, isPartOfSameBusiness, isSelf))
      return err(UNAUTHORIZED_ERROR);

    const timeProblem = Booking.timeRangeProblem(
      command.bookingStartTime,
      command.bookingEndTime,
    );
    if (timeProblem) return err(bookingTimeNotAllowed(timeProblem));

    const status = command.status ?? 'confirmed';
    if (!Booking.canHaveStatus(status, command.bookingStartTime))
      return err(bookingStatusNotAllowed(status, command.bookingStartTime));
    const holdsSlot = !Booking.statusFreesSlot(status); // a booking recorded as cancelled or no-show takes no time, so nothing can be in its way

    const teamMemberBelongs =
      await this.businessRepository.doesTeamMemberBelongToBusiness(
        command.userId,
        command.businessId,
      );

    if (!teamMemberBelongs.ok) return err(teamMemberBelongs.error);

    if (!teamMemberBelongs.value)
      return err(teamMemberNotInBusiness(command.userId));

    const service = await snapshotOfService(
      this.serviceRepository,
      command.serviceId,
      command.businessId,
    );
    if (!service.ok) return err(service.error);

    // Only the price can be set per booking; the duration is the booking's
    // real length, and the title and color come from the service.
    const serviceSnapshot = {
      ...service.value,
      cost: command.cost ?? service.value.cost,
      durationInMins: Booking.lengthInMins(
        command.bookingStartTime,
        command.bookingEndTime,
      ),
    };

    const customerBelongs =
      await this.businessRepository.doesCustomerBelongToBusiness(
        command.customerId,
        command.businessId,
      );

    if (!customerBelongs.ok) return err(customerBelongs.error);

    if (!customerBelongs.value)
      return err(customerNotInBusiness(command.customerId));

    // Staff can book a time the team member is off, but only knowingly: the
    // dashboard asks first, then sends the booking again with the flag.
    if (holdsSlot && !command.ignoreAvailability) {
      const unavailable = await this.findUnavailableReasons(command);
      if (!unavailable.ok) return err(unavailable.error);
      if (unavailable.value.length > 0)
        return err(
          teamMemberUnavailable(
            unavailable.value,
            command.bookingStartTime,
            command.bookingEndTime,
          ),
        );
    }

    const conflict = holdsSlot
      ? await this.bookingRepository.hasConflict(
          command.businessId,
          command.userId,
          command.bookingStartTime,
          command.bookingEndTime,
        )
      : ok(false);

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
      bookingStartTime: command.bookingStartTime,
      bookingEndTime: command.bookingEndTime,
      businessId: command.businessId,
      serviceId: command.serviceId,
      userId: command.userId,
      serviceSnapshot,
      customerId: command.customerId,
      createdBy: command.createdBy,
      status,
      notes: command.notes ?? null,
    });

    const saved = await this.bookingRepository.save(booking);
    if (!saved.ok) return err(saved.error);

    await this.notifyCustomer(booking);

    await this.notifyTeam(booking);

    return ok(booking);
  }

  /** Why the team member is off at the booking's time; empty when they aren't. */
  private async findUnavailableReasons(
    command: RegisterBookingCommand,
  ): Promise<Result<TeamMemberUnavailableReason[], InfrastructureError>> {
    const business = await this.businessRepository.findById(command.businessId);
    if (!business.ok) return err(business.error as InfrastructureError);
    if (!business.value) return ok([]); // the parties were just found in it

    return this.teamMemberAvailability.findUnavailableReasons({
      userId: command.userId,
      businessId: command.businessId,
      startTime: command.bookingStartTime,
      endTime: command.bookingEndTime,
      timeZone: business.value.locationDetails.timeZone,
    });
  }

  private async notifyTeam(booking: Booking): Promise<void> {
    await this.teamNotificationQueue.add('booking_created', {
      event: 'booking_created',
      businessId: booking.businessId,
      actorUserId: this.securityContext.userId,
      booking: toBookingTeamNotificationSnapshot(booking),
    });
  }

  /**
   * Only bookings made as confirmed get a confirmation; the worker checks the
   * business's switch. One entered after it started is a record of a visit,
   * not something to confirm.
   */
  private async notifyCustomer(booking: Booking): Promise<void> {
    if (booking.status !== 'confirmed') return;
    if (booking.hasStarted()) return;

    await this.customerNotificationQueue.add('booking_created', {
      event: 'booking_created',
      businessId: booking.businessId,
      booking: toBookingCustomerNotificationSnapshot(booking),
    });
  }
}

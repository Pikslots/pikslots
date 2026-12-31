import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable } from '@nestjs/common';
import {
  Booking,
  BookingConflictError,
  BookingNotFoundError,
  type BookingStatusNotAllowedError,
  type BookingCustomerEvent,
  type BookingRepository,
  type BookingTeamEvent,
  type BusinessRepository,
  type CustomerNotFoundError,
  EditBookingUseCase,
  EditBookingUseCaseCommand,
  err,
  IBookingRepository,
  IBusinessRepository,
  InfrastructureError,
  IServiceRepository,
  ok,
  Result,
  type ServiceNotFoundError,
  type ServiceRepository,
  type ServiceSnapshot,
  type TeamMemberUnavailableError,
  UnauthorizedError,
  type UserNotFoundError,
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
import {
  customerNotInBusiness,
  serviceNotInBusiness,
  teamMemberNotInBusiness,
} from '../errors/booking.party.errors';
import { bookingStatusNotAllowed } from '../errors/booking.status.errors';

import {
  TeamMemberAvailabilityService,
  teamMemberUnavailable,
} from '../../user/services/team.member.availability.service';

const UNAUTHORIZED_ERROR: UnauthorizedError = {
  kind: 'unauthorized',
  message: 'Cannot edit booking: unauthorized',
  timestamp: new Date(),
};

function sameSnapshot(a: ServiceSnapshot, b: ServiceSnapshot): boolean {
  return (
    a.title === b.title &&
    a.durationInMins === b.durationInMins &&
    a.cost === b.cost &&
    a.colorCode === b.colorCode
  );
}

@Injectable()
export class EditBookingUseCaseImpl implements EditBookingUseCase {
  constructor(
    @Inject(IBookingRepository)
    private readonly bookingRepository: BookingRepository,
    @Inject(IServiceRepository)
    private readonly serviceRepository: ServiceRepository,
    @Inject(IBusinessRepository)
    private readonly businessRepository: BusinessRepository,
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
    command: EditBookingUseCaseCommand,
  ): Promise<
    Result<
      Booking,
      | BookingNotFoundError
      | BookingConflictError
      | TeamMemberUnavailableError
      | BookingStatusNotAllowedError
      | ServiceNotFoundError
      | CustomerNotFoundError
      | UserNotFoundError
      | UnauthorizedError
      | InfrastructureError
    >
  > {
    const found = await this.bookingRepository.findById(command.bookingId);

    if (!found.ok) return err(found.error);

    if (!found.value) {
      return err<BookingNotFoundError>({
        kind: 'booking_not_found',
        by: 'id',
        value: command.bookingId,
        message: `Booking not found by id: ${command.bookingId}`,
        timestamp: new Date(),
      });
    }

    const isSelf = this.securityContext.userId === found.value.userId;
    const callerRole = this.securityContext.role;
    const isPartOfSameBusiness =
      this.securityContext.businessId === found.value.businessId;

    if (!Booking.canEditBooking(callerRole, isPartOfSameBusiness, isSelf))
      return err(UNAUTHORIZED_ERROR);

    const status = command.status ?? found.value.status;
    const startMoves =
      Date.parse(command.bookingStartTime) !==
      Date.parse(found.value.bookingStartTime);

    // Only checked when the status or the start changes, so a booking that
    // already has such a status can still have its notes or price edited.
    if (
      (status !== found.value.status || startMoves) &&
      !Booking.canHaveStatus(status, command.bookingStartTime)
    )
      return err(bookingStatusNotAllowed(status, command.bookingStartTime));

    // Each is checked only when it changes, so a booking whose customer or
    // team member has since been removed can still be edited.
    if (command.userId !== found.value.userId) {
      const teamMemberBelongs =
        await this.businessRepository.doesTeamMemberBelongToBusiness(
          command.userId,
          found.value.businessId,
        );
      if (!teamMemberBelongs.ok) return err(teamMemberBelongs.error);
      if (!teamMemberBelongs.value)
        return err(teamMemberNotInBusiness(command.userId));
    }

    if (command.customerId !== found.value.customerId) {
      const customerBelongs =
        await this.businessRepository.doesCustomerBelongToBusiness(
          command.customerId,
          found.value.businessId,
        );
      if (!customerBelongs.ok) return err(customerBelongs.error);
      if (!customerBelongs.value)
        return err(customerNotInBusiness(command.customerId));
    }

    let baseSnapshot = found.value.serviceSnapshot;
    if (command.serviceId !== found.value.serviceId) {
      const snapshot = await this.snapshotOfService(
        command.serviceId,
        found.value.businessId,
      );
      if (!snapshot.ok) return err(snapshot.error);
      baseSnapshot = snapshot.value;
    }

    // Price and duration can be set per booking; title and color always come
    // from the service.
    const serviceSnapshot: ServiceSnapshot = {
      ...baseSnapshot,
      cost: command.cost ?? baseSnapshot.cost,
      durationInMins: command.durationInMins ?? baseSnapshot.durationInMins,
    };

    // Only checked when the booking moves, so one that already overlaps a class
    // or booking can still have its status, notes or price edited.
    const movesBooking =
      command.userId !== found.value.userId ||
      startMoves ||
      Date.parse(command.bookingEndTime) !==
        Date.parse(found.value.bookingEndTime);

    // A cancelled or no-show booking holds no time, so it can move anywhere.
    // One made active again takes its time back, which may be taken by now.
    const holdsSlot = !Booking.statusFreesSlot(status);
    const reactivated = holdsSlot && !found.value.blocksSlot();
    const takesSlot = holdsSlot && (movesBooking || reactivated);

    // Staff can move a booking to a time the team member is off, but only
    // knowingly: the dashboard asks first, then sends the edit again with the flag.
    if (takesSlot && !command.ignoreAvailability) {
      const business = await this.businessRepository.findById(
        found.value.businessId,
      );
      if (!business.ok) return err(business.error as InfrastructureError);

      if (business.value) {
        const unavailable =
          await this.teamMemberAvailability.findUnavailableReasons({
            userId: command.userId,
            businessId: found.value.businessId,
            startTime: command.bookingStartTime,
            endTime: command.bookingEndTime,
            timeZone: business.value.locationDetails.timeZone,
          });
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
    }

    if (takesSlot) {
      const conflict = await this.bookingRepository.hasConflict(
        found.value.businessId,
        command.userId,
        command.bookingStartTime,
        command.bookingEndTime,
        found.value.id,
      );

      if (!conflict.ok) return err(conflict.error);

      if (conflict.value) {
        return err<BookingConflictError>({
          kind: 'booking_conflict',
          message:
            'This team member already has a booking or class at this time',
          timestamp: new Date(),
          startTime: command.bookingStartTime,
          endTime: command.bookingEndTime,
        });
      }
    }

    const updated = found.value.update({
      bookingStartTime: command.bookingStartTime,
      bookingEndTime: command.bookingEndTime,
      serviceId: command.serviceId,
      customerId: command.customerId,
      userId: command.userId,
      updatedBy: command.updatedBy,
      status,
      notes: command.notes ?? null,
      serviceSnapshot: sameSnapshot(
        serviceSnapshot,
        found.value.serviceSnapshot,
      )
        ? undefined
        : serviceSnapshot,
    });

    // Checked again as it is saved, so two moves to the same time can't both land
    const saved = takesSlot
      ? await this.bookingRepository.updateIfFree(updated)
      : await this.bookingRepository.update(updated);

    if (!saved.ok) return err(saved.error);

    // A price or duration change on its own isn't worth an email to anyone.
    if (updated.changedOnlyPriceOrDurationFrom(found.value)) return ok(updated);

    await this.notifyTeam(updated, found.value);
    if (command.notifyCustomer !== false)
      await this.notifyCustomer(updated, found.value);

    return ok(updated);
  }

  /**
   * Builds the booking's copy of a service's details from the service as it is
   * now. Only called when the booking moves to another service, so editing a
   * service later never rewrites the bookings already made for it.
   */
  private async snapshotOfService(
    serviceId: string,
    businessId: string,
  ): Promise<
    Result<ServiceSnapshot, ServiceNotFoundError | InfrastructureError>
  > {
    const found = await this.serviceRepository.findById(serviceId);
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

  /** Setting the status to cancelled is a cancellation, and is announced as one. */
  private async notifyTeam(booking: Booking, previous: Booking): Promise<void> {
    if (booking.isCancelled() && !previous.isCancelled()) {
      await this.teamNotificationQueue.add('booking_cancelled', {
        event: 'booking_cancelled',
        businessId: booking.businessId,
        actorUserId: this.securityContext.userId,
        booking: toBookingTeamNotificationSnapshot(booking),
      });
      return;
    }

    await this.teamNotificationQueue.add('booking_updated', {
      event: 'booking_updated',
      businessId: booking.businessId,
      actorUserId: this.securityContext.userId,
      booking: toBookingTeamNotificationSnapshot(booking),
      previous: toBookingTeamNotificationSnapshot(previous),
    });
  }

  /**
   * What the customer hears about:
   * - the booking was cancelled: that it is cancelled
   * - a pending or cancelled booking is confirmed: a confirmation, as for a new booking
   * - the time, service or team member changed: what changed
   *
   * Notes and other status edits don't reach them, and neither does anything
   * about a booking that is cancelled or a no-show. A booking moved to another
   * customer isn't announced to either of them. The caller can also opt out
   * with `notifyCustomer: false`, which the dashboard offers when the booking
   * has already started.
   */
  private async notifyCustomer(
    booking: Booking,
    previous: Booking,
  ): Promise<void> {
    if (booking.customerId !== previous.customerId) return;

    if (booking.isCancelled()) {
      if (previous.isCancelled()) return;
      await this.customerNotificationQueue.add('booking_cancelled', {
        event: 'booking_cancelled',
        businessId: booking.businessId,
        actor: 'team',
        booking: toBookingCustomerNotificationSnapshot(booking),
      });
      return;
    }

    if (!booking.blocksSlot()) return;

    if (booking.isNewlyConfirmedFrom(previous)) {
      await this.customerNotificationQueue.add('booking_created', {
        event: 'booking_created',
        businessId: booking.businessId,
        booking: toBookingCustomerNotificationSnapshot(booking),
      });
      return;
    }

    if (previous.isCancelled()) return; // made active again without being confirmed: as for a new booking, only a confirmed one is announced

    if (!booking.hasCustomerFacingChangesFrom(previous)) return;

    await this.customerNotificationQueue.add('booking_updated', {
      event: 'booking_updated',
      businessId: booking.businessId,
      actor: 'team',
      booking: toBookingCustomerNotificationSnapshot(booking),
      previous: toBookingCustomerNotificationSnapshot(previous),
    });
  }
}

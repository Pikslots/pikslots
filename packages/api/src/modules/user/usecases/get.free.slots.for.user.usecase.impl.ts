import { Inject, Injectable } from '@nestjs/common';
import {
  err,
  InfrastructureError,
  IUserRepository,
  ok,
  Result,
  Slot,
  UserNotFoundError,
} from '@pikslots/domain';
import type {
  GetFreeSlotsForUser,
  GetFreeSlotsForUserCommand,
  UserInactiveError,
  UserRepository,
  UserSuspendedError,
} from '@pikslots/domain';
import {
  bookingWindowRange,
  isoToMillis,
  millisToIso,
} from '@pikslots/datetime';
import { TeamMemberSlotsService } from '../services/team.member.slots.service';

@Injectable()
export class GetFreeSlotsForUserUseCaseImpl implements GetFreeSlotsForUser {
  constructor(
    @Inject(IUserRepository) private readonly userRepository: UserRepository,
    private readonly slots: TeamMemberSlotsService,
  ) {}

  async execute(
    command: GetFreeSlotsForUserCommand,
  ): Promise<
    Result<
      Slot[],
      | UserNotFoundError
      | UserSuspendedError
      | UserInactiveError
      | InfrastructureError
    >
  > {
    // Staff can book at short notice, so the dashboard's slots start from now
    const now = Date.now();
    const slots = await this.slots.findFreeSlots({
      userId: command.userId,
      businessId: command.businessId,
      date: command.date,
      timeZone: command.businessTimezone,
      durationInMins: command.durationInMins,
      bufferTimeInMins: command.bufferTimeInMins,
      earliestStartMs: now,
    });
    if (!slots.ok || command.ignoreLeadTime) return slots;

    // The booking page's start at now plus the business's lead time
    const policies = await this.userRepository.findBookingTimePolicies(
      command.businessId,
    );
    if (!policies.ok) return err(policies.error);
    const earliestStartMs = isoToMillis(
      bookingWindowRange(
        command.businessTimezone,
        policies.value.leadTime,
        policies.value.scheduleWindow,
        millisToIso(now),
      ).start,
    );

    return ok(
      slots.value.filter(
        (slot) => isoToMillis(slot.startTime) >= earliestStartMs,
      ),
    );
  }
}

import { Inject, Injectable } from '@nestjs/common';
import { err, IUserRepository, ok } from '@pikslots/domain';
import type {
  InfrastructureError,
  Result,
  TeamMemberUnavailableReason,
  UserRepository,
} from '@pikslots/domain';
import { findUnavailableReasons, toBlockedTimes } from '@pikslots/datetime';
import { expandTimeoff } from '../../timeoff/helpers/expand.timeoff';

export interface TeamMemberAvailabilityQuery {
  userId: string;
  businessId: string;
  startTime: string; // ISO 8601 UTC
  endTime: string; // ISO 8601 UTC
  timeZone: string; // the business's, which working hours and breaks are in
}

/**
 * Checks a time against a team member's working hours, breaks and time off:
 * what the free slots are made from, for a time that didn't come from them.
 * Other bookings and classes are not looked at; the booking repository's
 * conflict check covers those.
 */
@Injectable()
export class TeamMemberAvailabilityService {
  constructor(
    @Inject(IUserRepository) private readonly userRepository: UserRepository,
  ) {}

  /** The reasons the team member is unavailable at the time; empty when they are available. */
  async findUnavailableReasons(
    query: TeamMemberAvailabilityQuery,
  ): Promise<Result<TeamMemberUnavailableReason[], InfrastructureError>> {
    const { userId, businessId, startTime, endTime } = query;

    const user = await this.userRepository.findById(userId);
    if (!user.ok) return err(user.error as InfrastructureError);
    if (!user.value) return ok([]); // the caller has already checked the team member exists

    const breaks = await this.userRepository.findUserBreaks(userId, businessId);
    if (!breaks.ok) return err(breaks.error);

    const timeoffs = await this.userRepository.findUserTimeoffsForRange(
      userId,
      businessId,
      startTime,
      endTime,
    );
    if (!timeoffs.ok) return err(timeoffs.error);

    return ok(
      findUnavailableReasons({
        startTime,
        endTime,
        timezone: query.timeZone,
        workingHours: user.value.userWorkingHours,
        breaks: breaks.value,
        timeOff: toBlockedTimes(
          timeoffs.value.flatMap((timeoff) =>
            expandTimeoff(timeoff, startTime, endTime),
          ),
        ),
      }),
    );
  }
}

/** The error for a time the team member is unavailable at. */
export function teamMemberUnavailable(
  reasons: TeamMemberUnavailableReason[],
  startTime: string,
  endTime: string,
) {
  return {
    kind: 'team_member_unavailable' as const,
    reasons,
    message: TEAM_MEMBER_UNAVAILABLE_MESSAGES[reasons[0]],
    timestamp: new Date(),
    startTime,
    endTime,
  };
}

const TEAM_MEMBER_UNAVAILABLE_MESSAGES: Record<
  TeamMemberUnavailableReason,
  string
> = {
  outside_working_hours: "This time is outside the team member's working hours",
  break: 'The team member is on a break at this time',
  time_off: 'The team member is on time off at this time',
};

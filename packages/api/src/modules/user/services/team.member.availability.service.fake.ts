import { ok } from '@pikslots/domain';
import type {
  InfrastructureError,
  Result,
  TeamMemberUnavailableReason,
} from '@pikslots/domain';

/**
 * Stands in for TeamMemberAvailabilityService in use case tests. Every time
 * is available until a test sets `reasons`.
 */
export class TeamMemberAvailabilityFake {
  reasons: TeamMemberUnavailableReason[] = [];

  async findUnavailableReasons(): Promise<
    Result<TeamMemberUnavailableReason[], InfrastructureError>
  > {
    await Promise.resolve('');
    return ok(this.reasons);
  }
}

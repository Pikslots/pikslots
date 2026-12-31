import { ok } from '@pikslots/domain';
import type { InfrastructureError, Result } from '@pikslots/domain';

/**
 * Stands in for TeamMemberSlotsService in use case tests. Every time is a free
 * slot until a test sets `free` to false.
 */
export class TeamMemberSlotsFake {
  free = true;

  async isFreeSlot(): Promise<Result<boolean, InfrastructureError>> {
    await Promise.resolve('');
    return ok(this.free);
  }
}

import { Injectable, Scope } from '@nestjs/common';
import type { UserRole } from '@pikslots/domain';

@Injectable({ scope: Scope.REQUEST })
export class SecurityContext {
  userId: string;
  role: UserRole;
  businessId: string | null;
  sessionId?: string; // The caller's own session, so a response can mark it as the current one.
}

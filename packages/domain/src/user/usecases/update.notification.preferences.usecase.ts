import type { InfrastructureError, Result } from '../../shared';
import type { UserNotFoundError } from '../errors';
import type { User } from '../user.entity';
import type { NotificationPreferences } from '../value-objects';

/** Always targets the caller — notification preferences are personal settings. */
export interface UpdateNotificationPreferencesCommand {
  notificationPreferences: NotificationPreferences;
}

export const IUpdateNotificationPreferencesUseCase = Symbol(
  'IUpdateNotificationPreferencesUseCase',
);

export interface UpdateNotificationPreferencesUseCase {
  execute(
    command: UpdateNotificationPreferencesCommand,
  ): Promise<Result<User, UserNotFoundError | InfrastructureError>>;
}

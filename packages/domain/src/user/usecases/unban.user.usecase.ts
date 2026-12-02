import type { InfrastructureError, Result } from '../../shared';
import type {
  UserManagementNotAuthorizedError,
  UserNotFoundError,
  UserNotSuspendedError,
} from '../errors';
import type { User } from '../user.entity';

export interface UnbanUserCommand {
  userId: string;
}

export const IUnbanUserUseCase = Symbol('IUnbanUserUseCase');

export interface UnbanUserUseCase {
  execute(
    command: UnbanUserCommand,
  ): Promise<
    Result<
      User,
      | UserNotFoundError
      | UserManagementNotAuthorizedError
      | UserNotSuspendedError
      | InfrastructureError
    >
  >;
}

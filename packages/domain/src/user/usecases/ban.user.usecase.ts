import type { InfrastructureError, Result } from '../../shared';
import type { UserManagementNotAuthorizedError, UserNotFoundError } from '../errors';
import type { User } from '../user.entity';

export interface BanUserCommand {
  userId: string;
  reason?: string;
}

export const IBanUserUseCase = Symbol('IBanUserUseCase');

export interface BanUserUseCase {
  execute(
    command: BanUserCommand,
  ): Promise<
    Result<User, UserNotFoundError | UserManagementNotAuthorizedError | InfrastructureError>
  >;
}

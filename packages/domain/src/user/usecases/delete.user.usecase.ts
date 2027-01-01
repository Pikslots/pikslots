import type { InfrastructureError, Result } from '../../shared';
import type { HasUpcomingBookingsError } from '../../booking/errors';
import type { UserManagementNotAuthorizedError, UserNotFoundError } from '../errors';

export interface DeleteUserCommand {
  userId: string;
}

export const IDeleteUserUseCase = Symbol('IDeleteUserUseCase');

export interface DeleteUserUseCase {
  execute(
    command: DeleteUserCommand,
  ): Promise<
    Result<
      void,
      | UserNotFoundError
      | UserManagementNotAuthorizedError
      | HasUpcomingBookingsError
      | InfrastructureError
    >
  >;
}

import type { InfrastructureError, Result, UnauthorizedError } from '../../shared';
import type { HasUpcomingBookingsError } from '../../booking/errors';
import type { CustomerNotFoundError } from '../errors';

export interface DeleteCustomerCommand {
  id: string;
  deletedBy: string;
}

export const IDeleteCustomerUseCase = Symbol('IDeleteCustomerUseCase');

export interface DeleteCustomerUseCase {
  execute(
    command: DeleteCustomerCommand,
  ): Promise<
    Result<
      void,
      CustomerNotFoundError | HasUpcomingBookingsError | UnauthorizedError | InfrastructureError
    >
  >;
}

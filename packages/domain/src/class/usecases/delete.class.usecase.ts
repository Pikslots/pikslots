import type { InfrastructureError, Result, UnauthorizedError } from '../../shared';
import type { HasUpcomingBookingsError } from '../../booking/errors';
import type { ClassNotFoundError } from '../errors';

export const IDeleteClassUseCase = Symbol('IDeleteClassUseCase');

export interface DeleteClassUseCase {
  execute(
    id: string,
  ): Promise<
    Result<
      void,
      ClassNotFoundError | HasUpcomingBookingsError | UnauthorizedError | InfrastructureError
    >
  >;
}

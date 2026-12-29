import type { InfrastructureError, Result, UnauthorizedError } from '../../shared';
import type { ServiceGroupNotFoundError } from '../errors';

export const IDeleteServiceGroupUseCase = Symbol('IDeleteServiceGroupUseCase');

export interface DeleteServiceGroupUseCase {
  execute(
    id: string,
  ): Promise<Result<void, ServiceGroupNotFoundError | UnauthorizedError | InfrastructureError>>;
}

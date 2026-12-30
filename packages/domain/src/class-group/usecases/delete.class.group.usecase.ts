import type { InfrastructureError, Result, UnauthorizedError } from '../../shared';
import type { ClassGroupNotFoundError } from '../errors';

export const IDeleteClassGroupUseCase = Symbol('IDeleteClassGroupUseCase');

export interface DeleteClassGroupUseCase {
  execute(
    id: string,
  ): Promise<Result<void, ClassGroupNotFoundError | UnauthorizedError | InfrastructureError>>;
}

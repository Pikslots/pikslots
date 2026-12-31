import { Inject, Injectable } from '@nestjs/common';
import {
  err,
  IClassGroupRepository,
  InfrastructureError,
  Result,
  ClassGroup,
  ClassGroupNotFoundError,
} from '@pikslots/domain';
import type {
  DeleteClassGroupUseCase,
  ClassGroupRepository,
  UnauthorizedError,
} from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';

const UNAUTHORIZED_ERROR: UnauthorizedError = {
  kind: 'unauthorized',
  message: 'Can not delete class group : unauthorized!!!',
  timestamp: new Date(),
};

@Injectable()
export class DeleteClassGroupUseCaseImpl implements DeleteClassGroupUseCase {
  constructor(
    @Inject(IClassGroupRepository)
    private readonly classGroupRepository: ClassGroupRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    id: string,
  ): Promise<
    Result<
      void,
      ClassGroupNotFoundError | UnauthorizedError | InfrastructureError
    >
  > {
    const existing = await this.classGroupRepository.findById(id);

    if (!existing.ok) return err(existing.error);

    if (!existing.value) {
      return err<ClassGroupNotFoundError>({
        kind: 'class_group_not_found',
        by: 'id',
        value: id,
        message: `Class group not found against ${id}`,
        timestamp: new Date(),
      });
    }

    const isPartOfSameBusiness =
      this.securityContext.businessId === existing.value.businessId;

    if (
      !ClassGroup.canDeleteClassGroup(
        this.securityContext.role,
        isPartOfSameBusiness,
      )
    )
      return err(UNAUTHORIZED_ERROR);

    return await this.classGroupRepository.delete(id);
  }
}

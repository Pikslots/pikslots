import { Inject, Injectable } from '@nestjs/common';
import {
  err,
  IServiceGroupRepository,
  InfrastructureError,
  Result,
  ServiceGroup,
  ServiceGroupNotFoundError,
} from '@pikslots/domain';
import type {
  DeleteServiceGroupUseCase,
  ServiceGroupRepository,
  UnauthorizedError,
} from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';

const UNAUTHORIZED_ERROR: UnauthorizedError = {
  kind: 'unauthorized',
  message: 'Can not delete service group : unauthorized!!!',
  timestamp: new Date(),
};

@Injectable()
export class DeleteServiceGroupUseCaseImpl implements DeleteServiceGroupUseCase {
  constructor(
    @Inject(IServiceGroupRepository)
    private readonly serviceGroupRepository: ServiceGroupRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    id: string,
  ): Promise<
    Result<
      void,
      ServiceGroupNotFoundError | UnauthorizedError | InfrastructureError
    >
  > {
    const existing = await this.serviceGroupRepository.findById(id);

    if (!existing.ok) return err(existing.error);

    if (!existing.value) {
      return err<ServiceGroupNotFoundError>({
        kind: 'service_group_not_found',
        by: 'id',
        value: id,
        message: `Service group not found against ${id}`,
        timestamp: new Date(),
      });
    }

    const isPartOfSameBusiness =
      this.securityContext.businessId === existing.value.businessId;

    if (
      !ServiceGroup.canDeleteServiceGroup(
        this.securityContext.role,
        isPartOfSameBusiness,
      )
    )
      return err(UNAUTHORIZED_ERROR);

    return await this.serviceGroupRepository.delete(id);
  }
}

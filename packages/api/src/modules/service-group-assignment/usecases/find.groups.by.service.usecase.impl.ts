import { Inject, Injectable } from '@nestjs/common';
import {
  err,
  ok,
  InfrastructureError,
  IServiceGroupAssignmentRepository,
  Result,
  FindGroupsByServiceUseCase,
  ServiceGroupSummary,
} from '@pikslots/domain';
import type { ServiceGroupAssignmentRepository } from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { readScopeOf } from '../../../shared/security/context/read.scope';

@Injectable()
export class FindGroupsByServiceUseCaseImpl implements FindGroupsByServiceUseCase {
  constructor(
    @Inject(IServiceGroupAssignmentRepository)
    private readonly assignmentRepository: ServiceGroupAssignmentRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    serviceId: string,
  ): Promise<Result<ServiceGroupSummary[], InfrastructureError>> {
    const scope = readScopeOf(this.securityContext);

    if (!scope.canRead) return ok([]);

    const result = await this.assignmentRepository.findGroupsByService(
      serviceId,
      scope.businessId,
    );

    if (!result.ok) return err(result.error);

    return ok(result.value);
  }
}

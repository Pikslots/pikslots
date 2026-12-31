import { Inject, Injectable } from '@nestjs/common';
import {
  err,
  ok,
  InfrastructureError,
  IServiceGroupAssignmentRepository,
  Result,
  FindServicesByGroupUseCase,
  ServiceSummary,
} from '@pikslots/domain';
import type { ServiceGroupAssignmentRepository } from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { readScopeOf } from '../../../shared/security/context/read.scope';

@Injectable()
export class FindServicesByGroupUseCaseImpl implements FindServicesByGroupUseCase {
  constructor(
    @Inject(IServiceGroupAssignmentRepository)
    private readonly assignmentRepository: ServiceGroupAssignmentRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    serviceGroupId: string,
  ): Promise<Result<ServiceSummary[], InfrastructureError>> {
    const scope = readScopeOf(this.securityContext);

    if (!scope.canRead) return ok([]);

    const result = await this.assignmentRepository.findServicesByGroup(
      serviceGroupId,
      scope.businessId,
    );

    if (!result.ok) return err(result.error);

    return ok(result.value);
  }
}

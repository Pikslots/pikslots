import { Inject, Injectable } from '@nestjs/common';
import {
  err,
  ok,
  InfrastructureError,
  IServiceUserAssignmentRepository,
  Result,
  FindServicesByUserUseCase,
  ServiceSummary,
} from '@pikslots/domain';
import type { ServiceUserAssignmentRepository } from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { readScopeOf } from '../../../shared/security/context/read.scope';

@Injectable()
export class FindServicesByUserUseCaseImpl implements FindServicesByUserUseCase {
  constructor(
    @Inject(IServiceUserAssignmentRepository)
    private readonly assignmentRepository: ServiceUserAssignmentRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    userId: string,
  ): Promise<Result<ServiceSummary[], InfrastructureError>> {
    const scope = readScopeOf(this.securityContext);

    if (!scope.canRead) return ok([]);

    const result = await this.assignmentRepository.findServicesByUser(
      userId,
      scope.businessId,
    );

    if (!result.ok) return err(result.error);

    return ok(result.value);
  }
}

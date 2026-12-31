import { Inject, Injectable } from '@nestjs/common';
import {
  err,
  ok,
  InfrastructureError,
  IServiceUserAssignmentRepository,
  Result,
  FindUsersByServiceUseCase,
  UserSummary,
} from '@pikslots/domain';
import type { ServiceUserAssignmentRepository } from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { readScopeOf } from '../../../shared/security/context/read.scope';

@Injectable()
export class FindUsersByServiceUseCaseImpl implements FindUsersByServiceUseCase {
  constructor(
    @Inject(IServiceUserAssignmentRepository)
    private readonly assignmentRepository: ServiceUserAssignmentRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    serviceId: string,
  ): Promise<Result<UserSummary[], InfrastructureError>> {
    const scope = readScopeOf(this.securityContext);

    if (!scope.canRead) return ok([]);

    const result = await this.assignmentRepository.findUsersByService(
      serviceId,
      scope.businessId,
    );

    if (!result.ok) return err(result.error);

    return ok(result.value);
  }
}

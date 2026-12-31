import { Inject, Injectable } from '@nestjs/common';
import {
  ClassSummary,
  err,
  FindClassesByGroupUseCase,
  IClassGroupAssignmentRepository,
  InfrastructureError,
  ok,
  Result,
} from '@pikslots/domain';
import type { ClassGroupAssignmentRepository } from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { readScopeOf } from '../../../shared/security/context/read.scope';

@Injectable()
export class FindClassesByGroupUseCaseImpl implements FindClassesByGroupUseCase {
  constructor(
    @Inject(IClassGroupAssignmentRepository)
    private readonly assignmentRepository: ClassGroupAssignmentRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    classGroupId: string,
  ): Promise<Result<ClassSummary[], InfrastructureError>> {
    const scope = readScopeOf(this.securityContext);

    if (!scope.canRead) return ok([]);

    const result = await this.assignmentRepository.findClassesByGroup(
      classGroupId,
      scope.businessId,
    );

    if (!result.ok) return err(result.error);

    return ok(result.value);
  }
}

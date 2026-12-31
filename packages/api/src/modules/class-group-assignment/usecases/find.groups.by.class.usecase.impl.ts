import { Inject, Injectable } from '@nestjs/common';
import {
  ClassGroupSummary,
  err,
  FindGroupsByClassUseCase,
  IClassGroupAssignmentRepository,
  InfrastructureError,
  ok,
  Result,
} from '@pikslots/domain';
import type { ClassGroupAssignmentRepository } from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';
import { readScopeOf } from '../../../shared/security/context/read.scope';

@Injectable()
export class FindGroupsByClassUseCaseImpl implements FindGroupsByClassUseCase {
  constructor(
    @Inject(IClassGroupAssignmentRepository)
    private readonly assignmentRepository: ClassGroupAssignmentRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    classId: string,
  ): Promise<Result<ClassGroupSummary[], InfrastructureError>> {
    const scope = readScopeOf(this.securityContext);

    if (!scope.canRead) return ok([]);

    const result = await this.assignmentRepository.findGroupsByClass(
      classId,
      scope.businessId,
    );

    if (!result.ok) return err(result.error);

    return ok(result.value);
  }
}

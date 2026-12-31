import { Inject, Injectable } from '@nestjs/common';
import {
  Class,
  err,
  FindAllClassesByBusinessUseCase,
  IClassRepository,
  InfrastructureError,
  ok,
  Result,
} from '@pikslots/domain';

import type { ClassRepository, UnauthorizedError } from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';

const UNAUTHORIZED_ERROR: UnauthorizedError = {
  kind: 'unauthorized',
  message: 'Can not view classes : unauthorized!!!',
  timestamp: new Date(),
};
@Injectable()
export class FindAllClassesByBusinessUseCaseImpl implements FindAllClassesByBusinessUseCase {
  constructor(
    @Inject(IClassRepository)
    private readonly classRepository: ClassRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    businessId: string,
  ): Promise<Result<Class[], InfrastructureError | UnauthorizedError>> {
    const isPartOfSameBusiness = this.securityContext.businessId === businessId;

    if (!Class.canViewClass(this.securityContext.role, isPartOfSameBusiness))
      return err(UNAUTHORIZED_ERROR);

    const classes = await this.classRepository.findAllByBusiness(businessId);

    if (!classes.ok) return err(classes.error);

    return ok(classes.value);
  }
}

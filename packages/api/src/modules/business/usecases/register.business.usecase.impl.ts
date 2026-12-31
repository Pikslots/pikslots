import { Inject, Injectable } from '@nestjs/common';
import {
  Business,
  BusinessAlreadyExistsError,
  IBusinessRepository,
  InfrastructureError,
  RegisterBusinessUseCase,
  CreateBusinessCommand,
  Result,
  err,
  ok,
} from '@pikslots/domain';
import { v7 as uuidv7 } from 'uuid';
import type { BusinessRepository } from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';

@Injectable()
export class RegisterBusinessUseCaseImpl implements RegisterBusinessUseCase {
  constructor(
    @Inject(IBusinessRepository)
    private readonly businessRepository: BusinessRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    command: CreateBusinessCommand,
  ): Promise<
    Result<
      { message: 'success'; id: string },
      BusinessAlreadyExistsError | InfrastructureError
    >
  > {
    const ownerId = this.securityContext.userId;

    const business: Business = Business.create({
      id: uuidv7(),
      ownerId,
      slug: command.slug,
      name: command.name,
      industry: command.industry,
      defaultTimeZone: command.defaultTimeZone,
      language: command.language,
      createdBy: ownerId,
    });

    const result = await this.businessRepository.save(business);

    if (!result.ok) {
      return err(result.error);
    }

    return ok({ message: 'success', id: business.id });
  }
}

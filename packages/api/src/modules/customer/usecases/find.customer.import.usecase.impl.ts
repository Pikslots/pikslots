import { Inject, Injectable } from '@nestjs/common';
import {
  Customer,
  CustomerImport,
  err,
  ICustomerImportRepository,
  ok,
  type CustomerImportNotFoundError,
  type CustomerImportRepository,
  type FindCustomerImportUseCase,
  type InfrastructureError,
  type Result,
  type UnauthorizedError,
} from '@pikslots/domain';
import { SecurityContext } from '../../../shared/security/context/security.context';
import {
  IMPORT_NOT_FOUND,
  IMPORT_UNAUTHORIZED,
} from './customer.import.errors';

@Injectable()
export class FindCustomerImportUseCaseImpl implements FindCustomerImportUseCase {
  constructor(
    @Inject(ICustomerImportRepository)
    private readonly importRepository: CustomerImportRepository,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    importId: string,
  ): Promise<
    Result<
      CustomerImport,
      CustomerImportNotFoundError | UnauthorizedError | InfrastructureError
    >
  > {
    const found = await this.importRepository.findById(importId);
    if (!found.ok) return err(found.error);
    const customerImport = found.value;
    if (!customerImport) return err(IMPORT_NOT_FOUND(importId));

    if (
      !Customer.canImportExportCustomers(
        this.securityContext.role,
        this.securityContext.businessId === customerImport.businessId,
      )
    )
      return err(IMPORT_UNAUTHORIZED());

    return ok(customerImport);
  }
}

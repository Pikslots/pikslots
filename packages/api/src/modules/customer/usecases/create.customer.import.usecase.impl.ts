import { Inject, Injectable } from '@nestjs/common';
import {
  Customer,
  CustomerImport,
  err,
  ICustomerImportRepository,
  ok,
  type CreateCustomerImportCommand,
  type CreateCustomerImportResult,
  type CreateCustomerImportUseCase,
  type CustomerImportAlreadyActiveError,
  type CustomerImportFileInvalidError,
  type CustomerImportRepository,
  type InfrastructureError,
  type Result,
  type UnauthorizedError,
} from '@pikslots/domain';
import { CUSTOMER_IMPORT_LIMITS } from '@pikslots/shared';
import { SecurityContext } from '../../../shared/security/context/security.context';
import {
  IPikslotS3Service,
  type PikslotS3Service,
} from '../../../shared/s3/s3.service';
import { v7 as uuidv7 } from 'uuid';
import {
  CUSTOMER_IMPORT_CONTENT_TYPE,
  customerImportFolder,
  IMPORT_ALREADY_ACTIVE,
  IMPORT_FILE_INVALID,
  IMPORT_INFRASTRUCTURE,
  IMPORT_UNAUTHORIZED,
} from './customer.import.errors';

const MAX_FILE_NAME_LENGTH = 255;

@Injectable()
export class CreateCustomerImportUseCaseImpl implements CreateCustomerImportUseCase {
  constructor(
    @Inject(ICustomerImportRepository)
    private readonly importRepository: CustomerImportRepository,
    @Inject(IPikslotS3Service) private readonly s3Service: PikslotS3Service,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(
    command: CreateCustomerImportCommand,
  ): Promise<
    Result<
      CreateCustomerImportResult,
      | UnauthorizedError
      | CustomerImportAlreadyActiveError
      | CustomerImportFileInvalidError
      | InfrastructureError
    >
  > {
    const isPartOfSameBusiness =
      this.securityContext.businessId === command.businessId;
    if (
      !Customer.canImportExportCustomers(
        this.securityContext.role,
        isPartOfSameBusiness,
      )
    )
      return err(IMPORT_UNAUTHORIZED());

    const fileName = command.fileName.trim().slice(0, MAX_FILE_NAME_LENGTH);
    if (!fileName.toLowerCase().endsWith('.csv'))
      return err(IMPORT_FILE_INVALID('Only .csv files can be imported'));
    if (command.size <= 0) return err(IMPORT_FILE_INVALID('The file is empty'));
    if (command.size > CUSTOMER_IMPORT_LIMITS.maxBytes)
      return err(
        IMPORT_FILE_INVALID(
          `The file is larger than ${CUSTOMER_IMPORT_LIMITS.maxBytes / (1024 * 1024)} MB`,
        ),
      );

    const unfinished = await this.importRepository.findUnfinishedByBusiness(
      command.businessId,
    );
    if (!unfinished.ok) return err(unfinished.error);

    for (const existing of unfinished.value) {
      if (existing.isActive()) return err(IMPORT_ALREADY_ACTIVE(existing.id));
      // The presigned URL has expired, so this upload can never finish.
      const abandoned = existing.fail('The file was never uploaded');
      if (abandoned.ok) {
        const saved = await this.importRepository.update(abandoned.value);
        if (!saved.ok) return err(saved.error);
      }
    }

    const id = uuidv7();
    const folder = customerImportFolder(command.businessId);

    // Sign first: a failure here must not leave an upload that blocks the
    // business from importing until it is abandoned.
    let uploadUrl: string;
    try {
      uploadUrl = await this.s3Service.getPresignedUploadUrl({
        key: `${folder}/${id}.csv`,
        contentType: CUSTOMER_IMPORT_CONTENT_TYPE,
      });
    } catch (cause) {
      return err(
        IMPORT_INFRASTRUCTURE('Failed to create the upload URL', cause),
      );
    }

    const customerImport = CustomerImport.create({
      id,
      businessId: command.businessId,
      createdBy: this.securityContext.userId,
      fileKey: `${folder}/${id}.csv`,
      fileName,
    });

    const saved = await this.importRepository.save(customerImport);
    if (!saved.ok) return err(saved.error);

    return ok({ customerImport, uploadUrl });
  }
}

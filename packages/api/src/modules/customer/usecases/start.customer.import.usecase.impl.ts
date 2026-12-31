import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  Customer,
  CustomerImport,
  err,
  ICustomerImportRepository,
  ok,
  type CustomerImportFileInvalidError,
  type CustomerImportInvalidStateError,
  type CustomerImportNotFoundError,
  type CustomerImportRepository,
  type InfrastructureError,
  type Result,
  type StartCustomerImportUseCase,
  type UnauthorizedError,
} from '@pikslots/domain';
import { CUSTOMER_IMPORT_LIMITS } from '@pikslots/shared';
import { Queue } from 'bullmq';
import { SecurityContext } from '../../../shared/security/context/security.context';
import {
  IPikslotS3Service,
  type PikslotS3Service,
} from '../../../shared/s3/s3.service';
import { CUSTOMER_IMPORT_QUEUE } from '../../../shared/queue/jobs/pikslot.events';
import {
  CUSTOMER_IMPORT_JOB,
  type CustomerImportJobData,
} from '../../../shared/queue/jobs';
import {
  IMPORT_FILE_INVALID,
  IMPORT_INFRASTRUCTURE,
  IMPORT_INVALID_STATE,
  IMPORT_NOT_FOUND,
  IMPORT_UNAUTHORIZED,
} from './customer.import.errors';

type StartError =
  | CustomerImportNotFoundError
  | UnauthorizedError
  | CustomerImportInvalidStateError
  | CustomerImportFileInvalidError
  | InfrastructureError;

@Injectable()
export class StartCustomerImportUseCaseImpl implements StartCustomerImportUseCase {
  private readonly logger = new Logger(StartCustomerImportUseCaseImpl.name);

  constructor(
    @Inject(ICustomerImportRepository)
    private readonly importRepository: CustomerImportRepository,
    @Inject(IPikslotS3Service) private readonly s3Service: PikslotS3Service,
    @InjectQueue(CUSTOMER_IMPORT_QUEUE)
    private readonly importQueue: Queue<
      CustomerImportJobData,
      void,
      typeof CUSTOMER_IMPORT_JOB
    >,
    private readonly securityContext: SecurityContext,
  ) {}

  async execute(importId: string): Promise<Result<CustomerImport, StartError>> {
    const found = await this.importRepository.findById(importId);
    if (!found.ok) return err(found.error);
    const customerImport = found.value;
    if (!customerImport) return err(IMPORT_NOT_FOUND(importId));

    const { role, userId, businessId } = this.securityContext;
    if (
      !Customer.canImportExportCustomers(
        role,
        businessId === customerImport.businessId,
      ) ||
      !customerImport.canBeStartedBy(userId, role)
    )
      return err(IMPORT_UNAUTHORIZED());

    if (customerImport.status !== 'awaiting_upload')
      return err(IMPORT_INVALID_STATE('This import has already been started'));
    if (customerImport.isAbandoned())
      return err(
        IMPORT_INVALID_STATE('This upload has expired. Start a new import.'),
      );

    let size: number | null;
    try {
      size = await this.s3Service.getObjectSize(customerImport.fileKey);
    } catch (cause) {
      return err(
        IMPORT_INFRASTRUCTURE('Failed to check the uploaded file', cause),
      );
    }

    const fileProblem =
      size === null
        ? 'The file has not been uploaded'
        : size === 0
          ? 'The file is empty'
          : size > CUSTOMER_IMPORT_LIMITS.maxBytes
            ? `The file is larger than ${CUSTOMER_IMPORT_LIMITS.maxBytes / (1024 * 1024)} MB`
            : null;

    if (fileProblem) {
      // Finish it, so the business can start a new import straight away.
      const failed = await this.failImport(customerImport, fileProblem);
      if (!failed.ok) return err(failed.error);
      return err(IMPORT_FILE_INVALID(fileProblem));
    }

    const queued = customerImport.markQueued();
    if (!queued.ok) return err(IMPORT_INVALID_STATE(queued.error.message));

    const saved = await this.importRepository.update(queued.value);
    if (!saved.ok) return err(saved.error);

    try {
      // jobId = importId: starting twice can never queue two jobs.
      await this.importQueue.add(
        CUSTOMER_IMPORT_JOB,
        { importId },
        { jobId: importId },
      );
    } catch (cause) {
      await this.failImport(queued.value, 'The import could not be started');
      return err(
        IMPORT_INFRASTRUCTURE('Failed to queue the customer import', cause),
      );
    }

    return ok(queued.value);
  }

  private async failImport(
    customerImport: CustomerImport,
    reason: string,
  ): Promise<Result<void, InfrastructureError>> {
    const failed = customerImport.fail(reason);
    if (!failed.ok) return ok(undefined);
    const saved = await this.importRepository.update(failed.value);
    if (!saved.ok) return err(saved.error);
    await this.s3Service
      .deleteFile(customerImport.fileKey)
      .catch((error) =>
        this.logger.warn(
          `Failed to delete import file ${customerImport.fileKey}: ${String(error)}`,
        ),
      );
    return ok(undefined);
  }
}

import { Inject, Logger } from '@nestjs/common';
import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import {
  IProcessCustomerImportUseCase,
  type ProcessCustomerImportUseCase,
} from '@pikslots/domain';
import type { CustomerImportJob } from '../../../shared/queue/jobs';
import { CUSTOMER_IMPORT_QUEUE } from '../../../shared/queue/jobs/pikslot.events';

/**
 * Processes one customer CSV import per job. An error result throws so
 * BullMQ retries with backoff; the use case resumes after the last saved
 * chunk. Once the retries run out the import is marked failed, so the user
 * hears about it and can start another one.
 */
@Processor(CUSTOMER_IMPORT_QUEUE)
export class CustomerImportProcessor extends WorkerHost {
  private readonly logger = new Logger(CustomerImportProcessor.name);

  constructor(
    @Inject(IProcessCustomerImportUseCase)
    private readonly processCustomerImport: ProcessCustomerImportUseCase,
  ) {
    super();
  }

  async process(job: CustomerImportJob): Promise<void> {
    const result = await this.processCustomerImport.execute(job.data.importId);
    if (!result.ok) throw new Error(result.error.message);
  }

  @OnWorkerEvent('failed')
  async onFailed(job: CustomerImportJob | undefined, error: Error) {
    if (!job) return;
    const attempts = job.opts.attempts ?? 1;
    this.logger.warn(
      `Customer import ${job.data.importId} attempt ${job.attemptsMade}/${attempts} failed: ${error.message}`,
    );
    if (job.attemptsMade < attempts) return;

    const marked = await this.processCustomerImport.markFailed(
      job.data.importId,
      'The import stopped because of a server error. Customers added before it stopped were kept.',
    );
    if (!marked.ok)
      this.logger.error(
        `Failed to mark customer import ${job.data.importId} as failed: ${marked.error.message}`,
      );
  }
}

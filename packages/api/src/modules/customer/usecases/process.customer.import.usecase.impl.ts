import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  Customer,
  CustomerImport,
  err,
  ICustomerImportRepository,
  ICustomerRepository,
  ok,
  type AuditLogJobDataShape,
  type CustomerContactValues,
  type CustomerImportIssue,
  type CustomerImportRepository,
  type CustomerRepository,
  type InfrastructureError,
  type ProcessCustomerImportUseCase,
  type Result,
} from '@pikslots/domain';
import {
  CUSTOMER_IMPORT_LIMITS,
  isBlankCsvRow,
  parseCsv,
} from '@pikslots/shared';
import { Queue } from 'bullmq';
import { setImmediate as yieldToEventLoop } from 'node:timers/promises';
import { v7 as uuidv7 } from 'uuid';
import {
  IPikslotS3Service,
  type PikslotS3Service,
} from '../../../shared/s3/s3.service';
import { NotificationDispatchService } from '../../../shared/realtime/notification.dispatch.service';
import { NOTIFICATION_ICON_CLASS_NAMES } from '../../../shared/realtime/notification.dispatch.types';
import {
  AUDIT_LOG_QUEUE,
  PIKSLOT_EVENTS,
} from '../../../shared/queue/jobs/pikslot.events';
import type { AuditLogJobName } from '../../../shared/queue/jobs';
import { enqueueAuditLog } from '../../../shared/utils/audit.log.util';
import {
  mapCustomerCsvHeader,
  toImportCustomerRow,
  type CustomerCsvHeaderMap,
  type ImportCustomerRow,
} from '../mappers/customer.csv.import.mapper';
import { IMPORT_INFRASTRUCTURE } from './customer.import.errors';

/** Rows validated, checked and inserted per transaction. */
export const CUSTOMER_IMPORT_CHUNK_SIZE = 500;

const CUSTOMERS_HREF = '/home/customers';

type ContactField = keyof CustomerContactValues;

const CONTACT_FIELDS: {
  field: ContactField;
  label: string;
  read: (row: ImportCustomerRow) => string | null;
}[] = [
  {
    field: 'emails',
    label: 'Email',
    read: (r) => r.email?.toLowerCase() ?? null,
  },
  {
    field: 'additionalEmails',
    label: 'Additional Email',
    read: (r) => r.additionalEmail?.toLowerCase() ?? null,
  },
  {
    field: 'primaryPhones',
    label: 'Primary Phone',
    read: (r) => r.primaryPhone,
  },
  {
    field: 'additionalPhones',
    label: 'Additional Phone',
    read: (r) => r.additionalPhone,
  },
];

/**
 * Remembers the contacts of every accepted row so a later row reusing one is
 * skipped, per column like the unique indexes. Emails ignore case.
 */
class InFileContacts {
  private readonly seen: Record<ContactField, Map<string, number>> = {
    emails: new Map(),
    additionalEmails: new Map(),
    primaryPhones: new Map(),
    additionalPhones: new Map(),
  };

  /** The reason the row repeats an earlier one, or null. */
  duplicateOf(row: ImportCustomerRow): string | null {
    for (const { field, label, read } of CONTACT_FIELDS) {
      const value = read(row);
      const earlier = value === null ? undefined : this.seen[field].get(value);
      if (earlier !== undefined) return `Same ${label} as row ${earlier}`;
    }
    return null;
  }

  add(row: ImportCustomerRow): void {
    for (const { field, read } of CONTACT_FIELDS) {
      const value = read(row);
      if (value !== null) this.seen[field].set(value, row.row);
    }
  }
}

function contactValues(rows: ImportCustomerRow[]): CustomerContactValues {
  const values: CustomerContactValues = {
    emails: [],
    additionalEmails: [],
    primaryPhones: [],
    additionalPhones: [],
  };
  for (const row of rows)
    for (const { field, read } of CONTACT_FIELDS) {
      const value = read(row);
      if (value !== null) values[field].push(value);
    }
  return values;
}

type ReadFile =
  | { ok: true; header: CustomerCsvHeaderMap; rows: string[][] }
  | { ok: false; reason: string };

/**
 * Runs inside the BullMQ worker, so it has no request or SecurityContext: the
 * business and the creator come from the import itself, which was authorised
 * when it was created and started.
 */
@Injectable()
export class ProcessCustomerImportUseCaseImpl implements ProcessCustomerImportUseCase {
  private readonly logger = new Logger(ProcessCustomerImportUseCaseImpl.name);

  constructor(
    @Inject(ICustomerImportRepository)
    private readonly importRepository: CustomerImportRepository,
    @Inject(ICustomerRepository)
    private readonly customerRepository: CustomerRepository,
    @Inject(IPikslotS3Service) private readonly s3Service: PikslotS3Service,
    private readonly notificationDispatchService: NotificationDispatchService,
    @InjectQueue(AUDIT_LOG_QUEUE)
    private readonly auditLogQueue: Queue<
      AuditLogJobDataShape,
      void,
      AuditLogJobName
    >,
  ) {}

  async execute(
    importId: string,
  ): Promise<Result<CustomerImport | null, InfrastructureError>> {
    const found = await this.importRepository.findById(importId);
    if (!found.ok) return err(found.error);
    let current = found.value;
    if (!current || current.isFinished) return ok(current);

    let text: string;
    try {
      text = await this.s3Service.getObjectText(current.fileKey);
    } catch (cause) {
      if (cause instanceof TypeError)
        return this.finishFailed(
          current,
          'The file is not UTF-8 text. Save it as "CSV UTF-8" and try again.',
        );
      if ((cause as { name?: string })?.name === 'NoSuchKey')
        return this.finishFailed(current, 'The uploaded file is missing');
      return err(
        IMPORT_INFRASTRUCTURE('Failed to read the uploaded file', cause),
      );
    }

    const file = this.readFile(text);
    if (!file.ok) return this.finishFailed(current, file.reason);

    const processing = current.markProcessing(file.rows.length);
    // Not queued or processing (e.g. still awaiting upload): nothing to do.
    if (!processing.ok) return ok(current);
    current = processing.value;
    const started = await this.importRepository.update(current);
    if (!started.ok) return err(started.error);

    // Replay rows an earlier attempt already committed, so in-file duplicates
    // are judged exactly as in an uninterrupted run.
    const contacts = new InFileContacts();
    for (let i = 0; i < current.processedRows && i < file.rows.length; i++) {
      const cells = file.rows[i];
      if (isBlankCsvRow(cells)) continue;
      const row = toImportCustomerRow(cells, file.header, i + 2);
      if (row.ok && !contacts.duplicateOf(row.value)) contacts.add(row.value);
    }

    for (
      let start = current.processedRows;
      start < file.rows.length;
      start += CUSTOMER_IMPORT_CHUNK_SIZE
    ) {
      const chunk = await this.processChunk(current, file, start, contacts);
      if (!chunk.ok) return err(chunk.error);
      current = chunk.value;
      // Let API requests on this process run between chunks.
      await yieldToEventLoop();
    }

    const completed = current.complete();
    if (!completed.ok) return ok(current);
    current = completed.value;
    const saved = await this.importRepository.update(current);
    if (!saved.ok) return err(saved.error);

    await this.afterFinish(current);
    return ok(current);
  }

  async markFailed(
    importId: string,
    reason: string,
  ): Promise<Result<void, InfrastructureError>> {
    const found = await this.importRepository.findById(importId);
    if (!found.ok) return err(found.error);
    if (!found.value || found.value.isFinished) return ok(undefined);
    const failed = await this.finishFailed(found.value, reason);
    return failed.ok ? ok(undefined) : err(failed.error);
  }

  private readFile(text: string): ReadFile {
    const parsed = parseCsv(text);
    if (!parsed.ok)
      return {
        ok: false,
        reason: `Row ${parsed.row} has a quoted value that is never closed`,
      };

    const [headerRow, ...rows] = parsed.rows;
    if (!headerRow) return { ok: false, reason: 'The file is empty' };

    const header = mapCustomerCsvHeader(headerRow);
    if (!header)
      return {
        ok: false,
        reason: 'The file has no "First Name" column. Use the import template.',
      };

    if (rows.length > CUSTOMER_IMPORT_LIMITS.maxRows)
      return {
        ok: false,
        reason: `The file has more than ${CUSTOMER_IMPORT_LIMITS.maxRows.toLocaleString('en-US')} rows`,
      };

    return { ok: true, header, rows };
  }

  private async processChunk(
    current: CustomerImport,
    file: { header: CustomerCsvHeaderMap; rows: string[][] },
    start: number,
    contacts: InFileContacts,
  ): Promise<Result<CustomerImport, InfrastructureError>> {
    const end = Math.min(start + CUSTOMER_IMPORT_CHUNK_SIZE, file.rows.length);
    const issues: CustomerImportIssue[] = [];
    const candidates: ImportCustomerRow[] = [];

    for (let i = start; i < end; i++) {
      const cells = file.rows[i];
      if (isBlankCsvRow(cells)) continue;
      const rowNumber = i + 2; // the header is row 1

      const row = toImportCustomerRow(cells, file.header, rowNumber);
      if (!row.ok) {
        issues.push({ row: rowNumber, kind: 'failed', errors: row.errors });
        continue;
      }

      const duplicate = contacts.duplicateOf(row.value);
      if (duplicate) {
        issues.push({ row: rowNumber, kind: 'skipped', errors: [duplicate] });
        continue;
      }

      contacts.add(row.value);
      candidates.push(row.value);
    }

    const conflicts = await this.customerRepository.findContactConflicts(
      current.businessId,
      contactValues(candidates),
    );
    if (!conflicts.ok) return err(conflicts.error);

    const taken = {
      emails: new Set(conflicts.value.emails),
      additionalEmails: new Set(conflicts.value.additionalEmails),
      primaryPhones: new Set(conflicts.value.primaryPhones),
      additionalPhones: new Set(conflicts.value.additionalPhones),
    };

    const toCreate: { row: number; customer: Customer }[] = [];
    for (const row of candidates) {
      const clash = CONTACT_FIELDS.find(({ field, read }) => {
        const value = read(row);
        return value !== null && taken[field].has(value);
      });
      if (clash) {
        issues.push({
          row: row.row,
          kind: 'skipped',
          errors: [`${clash.label} already belongs to an existing customer`],
        });
        continue;
      }
      toCreate.push({ row: row.row, customer: this.toCustomer(row, current) });
    }

    const saved = await this.customerRepository.saveImportChunk(
      toCreate.map(({ customer }) => customer),
      (insertedIds) => {
        const raced: CustomerImportIssue[] = toCreate
          .filter(({ customer }) => !insertedIds.has(customer.id))
          .map(({ row }) => ({
            row,
            kind: 'skipped',
            errors: [
              'A customer with the same email or phone was added during the import',
            ],
          }));
        const all = [...issues, ...raced].sort((a, b) => a.row - b.row);

        const recorded = current.recordChunk({
          processedRows: end,
          created: insertedIds.size,
          skipped: all.filter((issue) => issue.kind === 'skipped').length,
          failed: all.filter((issue) => issue.kind === 'failed').length,
          issues: all,
        });
        // Throwing rolls the chunk's transaction back.
        if (!recorded.ok) throw new Error(recorded.error.message);
        return recorded.value;
      },
    );

    return saved;
  }

  private toCustomer(
    row: ImportCustomerRow,
    current: CustomerImport,
  ): Customer {
    return Customer.create({
      id: uuidv7(),
      name: { firstName: row.firstName, lastName: row.lastName },
      email: row.email,
      additionalEmail: row.additionalEmail,
      primaryPhone: row.primaryPhone,
      additionalPhone: row.additionalPhone,
      company: row.company,
      country: row.country,
      address: row.address,
      city: row.city,
      state: row.state,
      zipCode: row.zipCode,
      notes: row.notes,
      customerSocialLinks: row.customerSocialLinks,
      additionalFields: row.additionalFields,
      profileImageUrl: null,
      businessId: current.businessId,
      createdBy: current.createdBy,
    });
  }

  private async finishFailed(
    current: CustomerImport,
    reason: string,
  ): Promise<Result<CustomerImport, InfrastructureError>> {
    const failed = current.fail(reason);
    if (!failed.ok) return ok(current);
    const saved = await this.importRepository.update(failed.value);
    if (!saved.ok) return err(saved.error);
    await this.afterFinish(failed.value);
    return ok(failed.value);
  }

  /** Clean-up and messages; none of these may fail a finished import. */
  private async afterFinish(finished: CustomerImport): Promise<void> {
    await this.s3Service
      .deleteFile(finished.fileKey)
      .catch((error) =>
        this.logger.warn(
          `Failed to delete import file ${finished.fileKey}: ${String(error)}`,
        ),
      );

    const summary = `${finished.createdCount} created, ${finished.skippedCount} skipped, ${finished.failedCount} failed`;
    const completed = finished.status === 'completed';

    await this.notificationDispatchService.dispatch({
      userId: finished.createdBy,
      businessId: finished.businessId,
      kind: 'system',
      iconClassName: NOTIFICATION_ICON_CLASS_NAMES.system,
      title: completed ? 'Customer import finished' : 'Customer import failed',
      message: completed
        ? `${finished.fileName}: ${summary}`
        : `${finished.fileName}: ${finished.error ?? 'Something went wrong'}`,
      href: CUSTOMERS_HREF,
    });

    await enqueueAuditLog(
      this.auditLogQueue,
      PIKSLOT_EVENTS.AUDIT_LOG.CUSTOMER_IMPORT_FINISHED,
      {
        businessId: finished.businessId,
        userId: finished.createdBy,
        userType: 'user',
        action: PIKSLOT_EVENTS.AUDIT_LOG.CUSTOMER_IMPORT_FINISHED,
        description: completed
          ? `Customer import '${finished.fileName}' finished: ${summary}`
          : `Customer import '${finished.fileName}' failed: ${finished.error ?? 'unknown error'}`,
        entityType: 'customer_import',
        entityId: finished.id,
        occurredAt: new Date().toISOString(),
        metadata: {
          status: finished.status,
          created: finished.createdCount,
          skipped: finished.skippedCount,
          failed: finished.failedCount,
        },
      },
    );
  }
}

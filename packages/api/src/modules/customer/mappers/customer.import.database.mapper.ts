import { CustomerImport } from '@pikslots/domain';
import type { CustomerImportIssue } from '@pikslots/domain';
import { sql, type RawBuilder } from 'kysely';
import type {
  CustomerImportTableInsert,
  CustomerImportTableSelect,
} from '../../../shared/database/schema/customer.import.table';

export class CustomerImportPersistenceMapper {
  public persistenceToDomain(row: CustomerImportTableSelect): CustomerImport {
    return CustomerImport.reconstitute({
      id: row.id,
      businessId: row.business_id,
      createdBy: row.created_by,
      status: row.status,
      fileKey: row.file_key,
      fileName: row.file_name,
      totalRows: row.total_rows,
      processedRows: row.processed_rows,
      createdCount: row.created_count,
      skippedCount: row.skipped_count,
      failedCount: row.failed_count,
      issues: row.issues,
      error: row.error,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      finishedAt: row.finished_at,
    });
  }

  public domainToPersistence(customerImport: CustomerImport): Omit<
    CustomerImportTableInsert,
    'issues'
  > & {
    issues: RawBuilder<CustomerImportIssue[]>;
  } {
    const p = customerImport.toProps();
    return {
      id: p.id,
      business_id: p.businessId,
      created_by: p.createdBy,
      status: p.status,
      file_key: p.fileKey,
      file_name: p.fileName,
      total_rows: p.totalRows,
      processed_rows: p.processedRows,
      created_count: p.createdCount,
      skipped_count: p.skippedCount,
      failed_count: p.failedCount,
      // pg would send a JS array as a Postgres array, so jsonb gets explicit JSON
      issues: sql<CustomerImportIssue[]>`${JSON.stringify(p.issues)}::jsonb`,
      error: p.error,
      created_at: p.createdAt,
      updated_at: p.updatedAt,
      finished_at: p.finishedAt,
    };
  }
}

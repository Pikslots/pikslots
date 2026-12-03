import { SetMetadata } from '@nestjs/common';
import type { AuditLogJobName } from 'src/shared/queue/jobs';
import type { SecurityContext } from 'src/shared/security/context/security.context';

export const AUDIT_LOG_METADATA_KEY = 'audit_log';

/** What a resolver can read to build the audit entry after the handler succeeds. */
export interface AuditLogResolverContext<TBody = unknown, TData = unknown> {
  params: Record<string, string>;
  body: TBody;
  /** `data` of the `PikslotsBaseResponse` the handler returned. */
  data: TData;
  securityContext: SecurityContext;
}

export type AuditLogResolvable<TBody, TData, TValue = string> =
  | TValue
  | ((context: AuditLogResolverContext<TBody, TData>) => TValue);

export interface AuditLogOptions<TBody = any, TData = any> {
  /** Audit action name, e.g. PIKSLOT_EVENTS.AUDIT_LOG.BUSINESS_GENERAL_UPDATED. */
  action: AuditLogJobName;
  /** Human-readable sentence shown in the Activity feed. */
  description: AuditLogResolvable<TBody, TData>;
  /** Entity being changed. Defaults to 'business'. */
  entityType?: string;
  /** Id of the entity being changed. Defaults to the resolved business id. */
  entityId?: AuditLogResolvable<TBody, TData, string | undefined>;
  /**
   * Business the entry belongs to. Defaults to the `businessIdParam` route
   * param, falling back to the caller's session business.
   */
  businessId?: AuditLogResolvable<TBody, TData, string | null | undefined>;
  /** Route param holding the business id. Defaults to 'id'. */
  businessIdParam?: string;
}

/**
 * Marks a handler as an audited action.
 *
 * The handler's return value decides success: the event is only queued when it
 * completes without throwing, so failed updates never show up in the Activity
 * feed. Auditing is handled centrally by `AuditLogInterceptor`, which publishes
 * to the BullMQ `audit.log` queue consumed by `AuditLogEventProcessor`.
 *
 * @example
 * @AuditLog({
 *   action: PIKSLOT_EVENTS.AUDIT_LOG.BUSINESS_GENERAL_UPDATED,
 *   description: 'Updated general settings',
 * })
 * @Patch(BUSINESS_ENDPOINTS.UPDATE_GENERAL)
 *
 * @example
 * @AuditLog<EditServiceDto>({
 *   action: PIKSLOT_EVENTS.AUDIT_LOG.SERVICE_UPDATED,
 *   description: ({ body }) => `Service '${body.title}' was updated`,
 *   entityType: 'service',
 *   entityId: ({ params }) => params.serviceId,
 *   businessId: ({ body }) => body.businessId,
 * })
 */
export const AuditLog = <TBody = any, TData = any>(
  options: AuditLogOptions<TBody, TData>,
) => SetMetadata(AUDIT_LOG_METADATA_KEY, options);

import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  Scope,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { Observable, tap } from 'rxjs';
import type { AuditLogJobDataShape } from '@pikslots/domain';
import { AUDIT_LOG_QUEUE } from 'src/shared/queue/jobs/pikslot.events';
import type { AuditLogJobName } from 'src/shared/queue/jobs';
import { SecurityContext } from 'src/shared/security/context/security.context';
import { enqueueAuditLog } from 'src/shared/utils/audit.log.util';
import {
  AUDIT_LOG_METADATA_KEY,
  type AuditLogOptions,
  type AuditLogResolvable,
  type AuditLogResolverContext,
} from '../decorators/audit.log.decorator';

/**
 * Publishes an audit event to the BullMQ `audit.log` queue after a handler
 * decorated with `@AuditLog()` succeeds.
 *
 * Keeping this out of the use cases means audit coverage stays a cross-cutting
 * concern: handlers only declare *what* happened, and the audit module owns
 * *how* it is persisted (queue + processor + audit_logs table).
 */
@Injectable({ scope: Scope.REQUEST })
export class AuditLogInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    @InjectQueue(AUDIT_LOG_QUEUE)
    private readonly auditLogQueue: Queue<
      AuditLogJobDataShape,
      void,
      AuditLogJobName
    >,
    private readonly securityContext: SecurityContext,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const options = this.reflector.get<AuditLogOptions | undefined>(
      AUDIT_LOG_METADATA_KEY,
      context.getHandler(),
    );

    if (!options) return next.handle();

    return next.handle().pipe(
      // Only successful responses are audited. Handlers in this codebase
      // return error payloads as values (with a non-2xx status already set on
      // the response) instead of throwing, so the status must be checked here
      // in addition to relying on the absence of a thrown error.
      tap({
        next: (responseBody) => {
          const response = context
            .switchToHttp()
            .getResponse<{ statusCode: number }>();
          if (response.statusCode >= 400) return;

          void this.enqueue(context, options, responseBody);
        },
      }),
    );
  }

  private async enqueue(
    context: ExecutionContext,
    options: AuditLogOptions,
    responseBody: unknown,
  ): Promise<void> {
    try {
      const request = context.switchToHttp().getRequest<{
        params?: Record<string, string>;
        body?: unknown;
        ip?: string;
      }>();
      const params = request.params ?? {};

      const resolverContext: AuditLogResolverContext = {
        params,
        body: request.body ?? {},
        data: (responseBody as { data?: unknown } | undefined)?.data,
        securityContext: this.securityContext,
      };

      const businessId =
        options.businessId !== undefined
          ? (resolve(options.businessId, resolverContext) ?? null)
          : params[options.businessIdParam ?? 'id'] ||
            this.securityContext.businessId;
      const entityId =
        options.entityId !== undefined
          ? resolve(options.entityId, resolverContext)
          : businessId;
      const userId = this.securityContext.userId;

      if (!userId || !entityId) return;

      const payload: AuditLogJobDataShape = {
        businessId,
        userId,
        userType: 'user',
        action: options.action,
        description: resolve(options.description, resolverContext),
        entityType: options.entityType ?? 'business',
        entityId,
        occurredAt: new Date().toISOString(),
        ipAddress: request.ip,
      };

      await enqueueAuditLog(this.auditLogQueue, options.action, payload);
    } catch {
      // Audit failures must never break the request that triggered them.
    }
  }
}

function resolve<TValue>(
  value: AuditLogResolvable<unknown, unknown, TValue>,
  context: AuditLogResolverContext,
): TValue {
  return typeof value === 'function'
    ? (value as (ctx: AuditLogResolverContext) => TValue)(context)
    : value;
}

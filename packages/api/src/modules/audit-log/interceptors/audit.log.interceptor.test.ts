import type { CallHandler, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Queue } from 'bullmq';
import { firstValueFrom, of } from 'rxjs';
import type { AuditLogJobDataShape } from '@pikslots/domain';
import { PIKSLOT_EVENTS } from 'src/shared/queue/jobs/pikslot.events';
import type { AuditLogJobName } from 'src/shared/queue/jobs';
import type { SecurityContext } from 'src/shared/security/context/security.context';
import { AuditLogInterceptor } from './audit.log.interceptor';
import type { AuditLogOptions } from '../decorators/audit.log.decorator';

const handler = () => undefined;

const securityContext = {
  userId: 'user-1',
  role: 'Business Owner',
  businessId: 'biz-1',
} as SecurityContext;

function createContext({
  params = { id: 'biz-1' },
  body = {},
  statusCode = 200,
}: {
  params?: Record<string, string>;
  body?: Record<string, unknown>;
  statusCode?: number;
} = {}): ExecutionContext {
  return {
    getHandler: () => handler,
    switchToHttp: () => ({
      getRequest: () => ({ params, body, ip: '127.0.0.1' }),
      getResponse: () => ({ statusCode }),
    }),
  } as unknown as ExecutionContext;
}

function createNext(response: unknown = { ok: true }): CallHandler {
  return { handle: () => of(response) };
}

describe('AuditLogInterceptor', () => {
  let reflector: { get: jest.Mock };
  let queue: { add: jest.Mock };
  let interceptor: AuditLogInterceptor;

  const options: AuditLogOptions = {
    action: PIKSLOT_EVENTS.AUDIT_LOG.BUSINESS_GENERAL_UPDATED,
    description: 'Updated general settings',
  };

  beforeEach(() => {
    securityContext.userId = 'user-1';
    reflector = { get: jest.fn() };
    queue = { add: jest.fn().mockResolvedValue(undefined) };

    interceptor = new AuditLogInterceptor(
      reflector as unknown as Reflector,
      queue as unknown as Queue<AuditLogJobDataShape, void, AuditLogJobName>,
      securityContext,
    );
  });

  it('passes through without queueing when the handler is not decorated', async () => {
    reflector.get.mockReturnValue(undefined);

    await firstValueFrom(interceptor.intercept(createContext(), createNext()));

    expect(queue.add).not.toHaveBeenCalled();
  });

  it('queues an audit event when a decorated handler succeeds', async () => {
    reflector.get.mockReturnValue(options);

    const result = await firstValueFrom(
      interceptor.intercept(createContext(), createNext()),
    );
    await Promise.resolve();

    expect(result).toEqual({ ok: true });
    expect(queue.add).toHaveBeenCalledWith(
      options.action,
      expect.objectContaining({
        businessId: 'biz-1',
        userId: 'user-1',
        userType: 'user',
        action: options.action,
        description: 'Updated general settings',
        entityType: 'business',
        entityId: 'biz-1',
        ipAddress: '127.0.0.1',
      }),
    );
  });

  it('falls back to the session business and honours custom options', async () => {
    reflector.get.mockReturnValue({
      ...options,
      entityType: 'business-settings',
      businessIdParam: 'businessId',
    });

    await firstValueFrom(
      interceptor.intercept(
        createContext({ params: { businessId: 'biz-from-route' } }),
        createNext(),
      ),
    );
    await Promise.resolve();

    expect(queue.add).toHaveBeenCalledWith(
      options.action,
      expect.objectContaining({
        businessId: 'biz-from-route',
        entityType: 'business-settings',
      }),
    );
  });

  it('resolves description, entity and business from the request and response', async () => {
    reflector.get.mockReturnValue({
      action: PIKSLOT_EVENTS.AUDIT_LOG.SERVICE_CREATED,
      description: ({ body }: { body: { title: string } }) =>
        `Service '${body.title}' was created`,
      entityType: 'service',
      entityId: ({ data }: { data: { id: string } }) => data.id,
      businessId: ({ body }: { body: { businessId: string } }) =>
        body.businessId,
    } satisfies AuditLogOptions);

    await firstValueFrom(
      interceptor.intercept(
        createContext({
          params: {},
          body: { title: 'Haircut', businessId: 'biz-from-body' },
        }),
        createNext({ data: { message: 'success', id: 'service-1' } }),
      ),
    );
    await Promise.resolve();

    expect(queue.add).toHaveBeenCalledWith(
      PIKSLOT_EVENTS.AUDIT_LOG.SERVICE_CREATED,
      expect.objectContaining({
        businessId: 'biz-from-body',
        description: "Service 'Haircut' was created",
        entityType: 'service',
        entityId: 'service-1',
      }),
    );
  });

  it('queues with a null business for platform-level actions', async () => {
    reflector.get.mockReturnValue({
      action: PIKSLOT_EVENTS.AUDIT_LOG.SERVICE_DELETED,
      description: 'Service was deleted',
      entityType: 'service',
      entityId: ({ params }: { params: Record<string, string> }) =>
        params.serviceId,
      businessId: () => null,
    } satisfies AuditLogOptions);

    await firstValueFrom(
      interceptor.intercept(
        createContext({ params: { serviceId: 'service-1' } }),
        createNext(),
      ),
    );
    await Promise.resolve();

    expect(queue.add).toHaveBeenCalledWith(
      PIKSLOT_EVENTS.AUDIT_LOG.SERVICE_DELETED,
      expect.objectContaining({ businessId: null, entityId: 'service-1' }),
    );
  });

  it('does not queue when the entity id cannot be resolved', async () => {
    reflector.get.mockReturnValue({
      ...options,
      entityId: ({ data }: { data?: { id?: string } }) => data?.id,
    } satisfies AuditLogOptions);

    await firstValueFrom(interceptor.intercept(createContext(), createNext()));
    await Promise.resolve();

    expect(queue.add).not.toHaveBeenCalled();
  });

  it('does not queue when the handler returned an error response', async () => {
    reflector.get.mockReturnValue(options);

    await firstValueFrom(
      interceptor.intercept(createContext({ statusCode: 404 }), createNext()),
    );
    await Promise.resolve();

    expect(queue.add).not.toHaveBeenCalled();
  });

  it('does not queue when there is no authenticated user', async () => {
    reflector.get.mockReturnValue(options);
    securityContext.userId = '';

    await firstValueFrom(
      interceptor.intercept(createContext({ params: {} }), createNext()),
    );
    await Promise.resolve();

    expect(queue.add).not.toHaveBeenCalled();
  });
});

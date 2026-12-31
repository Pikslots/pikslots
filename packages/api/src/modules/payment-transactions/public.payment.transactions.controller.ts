import { InjectQueue } from '@nestjs/bullmq';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Logger,
  Param,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiExcludeEndpoint, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PAYMENT_WEBHOOK_EVENTS } from '@pikslots/domain';
import type { PaymentWebhookEvent } from '@pikslots/domain';
import { PAYMENT_TRANSACTION_ENDPOINTS } from '@pikslots/shared';
import type {
  CheckoutPaymentResponse,
  PublicPaymentStatusResponse,
} from '@pikslots/shared';
import { Queue } from 'bullmq';
import type { Request, Response } from 'express';
import type { Env } from '../../shared/config/env';
import { PAYMENT_TRANSACTION_QUEUE } from '../../shared/queue/jobs/pikslot.events';
import {
  PAYMENT_TRANSACTION_JOBS,
  paymentTransactionJobIds,
  type PaymentWebhookJobData,
} from '../../shared/queue/jobs';
import { PikslotsBaseErrorResponse } from '../../shared/types/base.error.response';
import { PikslotsBaseResponse } from '../../shared/types/base.response';
import { mapPaymentTransactionError } from './errors/payment.transactions.errors.map';
import { PaymentTransactionsUseCasesFactory } from './factory/payment.transactions.usecases.factory';
import { PaymentTransactionResponseMapper } from './mappers/payment.transaction.response.mapper';
import { clientIp, IpAllowlist } from './webhook/ip.allowlist';
import { UuidParamPipe } from '../../shared/pipes/uuid.param.pipe';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The booking page's payment calls and YooKassa's notifications. No session:
 * these routes are listed as public in SessionVerifcationMiddleware.
 */
@ApiTags('Public payment transactions')
@Controller('')
export class PublicPaymentTransactionsController {
  private readonly logger = new Logger(
    PublicPaymentTransactionsController.name,
  );
  private readonly webhookAllowlist: IpAllowlist;
  private readonly trustedProxies: IpAllowlist;

  constructor(
    private readonly useCases: PaymentTransactionsUseCasesFactory,
    @InjectQueue(PAYMENT_TRANSACTION_QUEUE)
    private readonly queue: Queue<PaymentWebhookJobData, void, string>,
    config: ConfigService<Env, true>,
  ) {
    this.webhookAllowlist = new IpAllowlist(
      config.get('YOOKASSA_WEBHOOK_IP_ALLOWLIST', { infer: true }),
    );
    this.trustedProxies = new IpAllowlist(
      config.get('TRUSTED_PROXY_IPS', { infer: true }),
    );
  }

  // ── Booking page ────────────────────────────────────────────────────────────

  @ApiOperation({
    summary:
      "A payment's status, re-checked with YooKassa; polled by the booking page",
  })
  @Get(PAYMENT_TRANSACTION_ENDPOINTS.PUBLIC_STATUS)
  async paymentStatus(
    @Res({ passthrough: true }) res: Response,
    @Param('transactionId', UuidParamPipe) transactionId: string,
  ): Promise<
    | PikslotsBaseErrorResponse
    | PikslotsBaseResponse<PublicPaymentStatusResponse>
  > {
    const result = await this.useCases.getPublicPaymentStatusUseCase.execute({
      transactionId,
    });
    if (!result.ok) {
      const error = mapPaymentTransactionError(result.error);
      res.status(error.statusCode);
      return error;
    }
    res.status(HttpStatus.OK);
    return new PikslotsBaseResponse(
      PaymentTransactionResponseMapper.publicStatus(result.value),
      HttpStatus.OK,
    );
  }

  @ApiOperation({
    summary:
      'A new payment for the same booking, after the payment form expired',
  })
  @Post(PAYMENT_TRANSACTION_ENDPOINTS.PUBLIC_RETRY)
  async retryPayment(
    @Res({ passthrough: true }) res: Response,
    @Param('transactionId', UuidParamPipe) transactionId: string,
  ): Promise<
    PikslotsBaseErrorResponse | PikslotsBaseResponse<CheckoutPaymentResponse>
  > {
    const result = await this.useCases.retryBookingPaymentUseCase.execute({
      transactionId,
    });
    if (!result.ok) {
      const error = mapPaymentTransactionError(result.error);
      res.status(error.statusCode);
      return error;
    }
    res.status(HttpStatus.CREATED);
    return new PikslotsBaseResponse(
      PaymentTransactionResponseMapper.checkout(
        result.value.transaction,
        result.value.confirmationToken,
      ),
      HttpStatus.CREATED,
    );
  }

  // ── YooKassa ────────────────────────────────────────────────────────────────

  /**
   * YooKassa notifications. They aren't signed, so only YooKassa's addresses
   * are accepted and the body is never trusted: a job re-fetches the object
   * from YooKassa with the provider's own credentials. Answers 200 at once;
   * YooKassa retries anything else for 24 hours.
   */
  @ApiExcludeEndpoint()
  @Post(PAYMENT_TRANSACTION_ENDPOINTS.WEBHOOK)
  @HttpCode(HttpStatus.OK)
  async webhook(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Param('providerId') providerId: string,
    @Body() body: unknown,
  ): Promise<PikslotsBaseErrorResponse | { ok: true }> {
    const ip = clientIp(
      req.socket.remoteAddress,
      req.headers['x-forwarded-for'],
      this.trustedProxies,
    );
    if (!this.webhookAllowlist.includes(ip)) {
      this.logger.warn(`Refused a YooKassa webhook from ${ip ?? 'unknown'}`);
      res.status(HttpStatus.FORBIDDEN);
      return new PikslotsBaseErrorResponse('Forbidden', HttpStatus.FORBIDDEN);
    }

    const notification = readNotification(body);
    // not something we act on: say so with 200, or YooKassa keeps retrying
    if (!notification || !UUID.test(providerId)) return { ok: true };

    const data: PaymentWebhookJobData = { providerId, ...notification };
    try {
      await this.queue.add(PAYMENT_TRANSACTION_JOBS.WEBHOOK, data, {
        jobId: paymentTransactionJobIds.webhook(data),
      });
    } catch (cause) {
      // not queued: a non-2xx makes YooKassa retry
      this.logger.error(`Failed to queue a YooKassa webhook: ${String(cause)}`);
      res.status(HttpStatus.SERVICE_UNAVAILABLE);
      return new PikslotsBaseErrorResponse(
        'Try again later',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    return { ok: true };
  }
}

/** The event and object id of a notification; nothing else is read. */
function readNotification(
  body: unknown,
): { event: PaymentWebhookEvent; objectId: string } | null {
  if (typeof body !== 'object' || body === null) return null;
  const { event, object } = body as { event?: unknown; object?: unknown };
  if (
    typeof event !== 'string' ||
    !(PAYMENT_WEBHOOK_EVENTS as readonly string[]).includes(event)
  )
    return null;
  const id =
    typeof object === 'object' && object !== null
      ? (object as { id?: unknown }).id
      : undefined;
  if (typeof id !== 'string' || !/^[\w-]{1,64}$/.test(id)) return null;
  return { event: event as PaymentWebhookEvent, objectId: id };
}

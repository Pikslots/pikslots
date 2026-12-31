import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Param,
  Post,
  Query,
  Res,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { PaymentTarget } from '@pikslots/domain';
import { PAYMENT_TRANSACTION_ENDPOINTS } from '@pikslots/shared';
import type {
  FindBusinessPaymentTransactionsResponse,
  FindTargetPaymentTransactionResponse,
  PaymentTransactionResponse,
} from '@pikslots/shared';
import { AuditLog } from '../../shared/audit-log/audit.log.decorator';
import { AuditLogInterceptor } from '../../shared/audit-log/audit.log.interceptor';
import { PIKSLOT_EVENTS } from '../../shared/queue/jobs/pikslot.events';
import { Roles } from '../../shared/security/guards/roles.decorator';
import { RolesGuard } from '../../shared/security/guards/roles.guard';
import { PikslotsBaseErrorResponse } from '../../shared/types/base.error.response';
import { PikslotsBaseResponse } from '../../shared/types/base.response';
import {
  FindBusinessPaymentTransactionsDto,
  RefundPaymentTransactionDto,
} from './dto/payment.transactions.dtos';
import {
  mapPaymentTransactionError,
  type PaymentTransactionError,
} from './errors/payment.transactions.errors.map';
import { PaymentTransactionsUseCasesFactory } from './factory/payment.transactions.usecases.factory';
import { PaymentTransactionResponseMapper } from './mappers/payment.transaction.response.mapper';
import { UuidParamPipe } from '../../shared/pipes/uuid.param.pipe';

type Reply<T> = Promise<PikslotsBaseErrorResponse | PikslotsBaseResponse<T>>;

/** Settings → Payments → Transactions, and the payment panel of a booking. */
@ApiTags('Payment transactions')
@Controller('')
@UseGuards(RolesGuard)
@Roles('Platform Owner', 'Business Owner', 'Admin')
@UseInterceptors(AuditLogInterceptor)
export class PaymentTransactionsController {
  constructor(private readonly useCases: PaymentTransactionsUseCasesFactory) {}

  private fail(
    res: Response,
    error: PaymentTransactionError,
  ): PikslotsBaseErrorResponse {
    const response = mapPaymentTransactionError(error);
    res.status(response.statusCode);
    return response;
  }

  private send<T>(res: Response, data: T, status = HttpStatus.OK) {
    res.status(status);
    return new PikslotsBaseResponse<T>(data, status);
  }

  @ApiOperation({
    summary: 'Payments and their refunds, newest first, a page at a time',
  })
  @Get(PAYMENT_TRANSACTION_ENDPOINTS.FIND_BY_BUSINESS)
  async findTransactions(
    @Res({ passthrough: true }) res: Response,
    @Param('id', UuidParamPipe) businessId: string,
    @Query() query: FindBusinessPaymentTransactionsDto,
  ): Reply<FindBusinessPaymentTransactionsResponse> {
    const result =
      await this.useCases.findBusinessPaymentTransactionsUseCase.execute({
        businessId,
        status: query.status,
        from: query.from,
        to: query.to,
        cursor: query.cursor,
        limit: query.limit,
      });
    if (!result.ok) return this.fail(res, result.error);
    return this.send(res, {
      transactions: result.value.transactions.map((item) =>
        PaymentTransactionResponseMapper.transaction(item),
      ),
      nextCursor: result.value.nextCursor,
    });
  }

  @ApiOperation({ summary: "A booking's newest payment, or null" })
  @Get(PAYMENT_TRANSACTION_ENDPOINTS.FIND_FOR_BOOKING)
  async findForBooking(
    @Res({ passthrough: true }) res: Response,
    @Param('id', UuidParamPipe) businessId: string,
    @Param('bookingId', UuidParamPipe) bookingId: string,
  ): Reply<FindTargetPaymentTransactionResponse> {
    return this.findForTarget(res, businessId, { kind: 'booking', bookingId });
  }

  @ApiOperation({ summary: "A class guest's newest payment, or null" })
  @Get(PAYMENT_TRANSACTION_ENDPOINTS.FIND_FOR_CLASS_SEAT)
  async findForClassSeat(
    @Res({ passthrough: true }) res: Response,
    @Param('id', UuidParamPipe) businessId: string,
    @Param('classSessionId', UuidParamPipe) classSessionId: string,
    @Param('customerId', UuidParamPipe) customerId: string,
  ): Reply<FindTargetPaymentTransactionResponse> {
    return this.findForTarget(res, businessId, {
      kind: 'class_seat',
      classSessionId,
      customerId,
    });
  }

  private async findForTarget(
    res: Response,
    businessId: string,
    target: PaymentTarget,
  ): Reply<FindTargetPaymentTransactionResponse> {
    const result =
      await this.useCases.findTargetPaymentTransactionUseCase.execute({
        businessId,
        target,
      });
    if (!result.ok) return this.fail(res, result.error);
    return this.send(
      res,
      result.value
        ? PaymentTransactionResponseMapper.transaction(result.value)
        : null,
    );
  }

  @ApiOperation({ summary: 'Capture a payment waiting for capture (two-step)' })
  @AuditLog({
    action: PIKSLOT_EVENTS.AUDIT_LOG.PAYMENT_TRANSACTION_CAPTURED,
    description: 'Captured a payment',
    entityType: 'payment_transaction',
    entityId: ({ params }) => params.transactionId,
  })
  @Post(PAYMENT_TRANSACTION_ENDPOINTS.CAPTURE)
  async capture(
    @Res({ passthrough: true }) res: Response,
    @Param('transactionId', UuidParamPipe) transactionId: string,
  ): Reply<PaymentTransactionResponse> {
    const result = await this.useCases.capturePaymentUseCase.execute({
      transactionId,
    });
    if (!result.ok) return this.fail(res, result.error);
    return this.send(
      res,
      PaymentTransactionResponseMapper.transaction({
        transaction: result.value,
        refunds: [],
      }),
    );
  }

  @ApiOperation({
    summary: 'Cancel a payment waiting for capture: the held money goes back',
  })
  @AuditLog({
    action: PIKSLOT_EVENTS.AUDIT_LOG.PAYMENT_TRANSACTION_CANCELED,
    description: 'Cancelled a held payment',
    entityType: 'payment_transaction',
    entityId: ({ params }) => params.transactionId,
  })
  @Post(PAYMENT_TRANSACTION_ENDPOINTS.CANCEL)
  async cancel(
    @Res({ passthrough: true }) res: Response,
    @Param('transactionId', UuidParamPipe) transactionId: string,
  ): Reply<PaymentTransactionResponse> {
    const result = await this.useCases.cancelPaymentUseCase.execute({
      transactionId,
    });
    if (!result.ok) return this.fail(res, result.error);
    return this.send(
      res,
      PaymentTransactionResponseMapper.transaction({
        transaction: result.value,
        refunds: [],
      }),
    );
  }

  @ApiOperation({ summary: 'Refund a payment in full or in part' })
  @AuditLog<RefundPaymentTransactionDto>({
    action: PIKSLOT_EVENTS.AUDIT_LOG.PAYMENT_TRANSACTION_REFUNDED,
    description: ({ body }) =>
      body.amount
        ? `Refunded ${body.amount} of a payment`
        : 'Refunded a payment in full',
    entityType: 'payment_transaction',
    entityId: ({ params }) => params.transactionId,
  })
  @Post(PAYMENT_TRANSACTION_ENDPOINTS.REFUND)
  async refund(
    @Res({ passthrough: true }) res: Response,
    @Param('transactionId', UuidParamPipe) transactionId: string,
    @Body() dto: RefundPaymentTransactionDto,
  ): Reply<PaymentTransactionResponse> {
    const result = await this.useCases.refundPaymentUseCase.execute({
      transactionId,
      amount: dto.amount,
      reason: dto.reason,
    });
    if (!result.ok) return this.fail(res, result.error);
    return this.send(
      res,
      PaymentTransactionResponseMapper.transaction(result.value),
      HttpStatus.CREATED,
    );
  }
}

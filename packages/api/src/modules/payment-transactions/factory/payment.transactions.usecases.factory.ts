import { Inject, Injectable } from '@nestjs/common';
import {
  ICancelPaymentUseCase,
  ICapturePaymentUseCase,
  IFindBusinessPaymentTransactionsUseCase,
  IFindTargetPaymentTransactionUseCase,
  IGetPublicPaymentStatusUseCase,
  IRefundPaymentUseCase,
  IRetryBookingPaymentUseCase,
} from '@pikslots/domain';
import type {
  CancelPaymentUseCase,
  CapturePaymentUseCase,
  FindBusinessPaymentTransactionsUseCase,
  FindTargetPaymentTransactionUseCase,
  GetPublicPaymentStatusUseCase,
  RefundPaymentUseCase,
  RetryBookingPaymentUseCase,
} from '@pikslots/domain';

@Injectable()
export class PaymentTransactionsUseCasesFactory {
  @Inject(IFindBusinessPaymentTransactionsUseCase)
  public readonly findBusinessPaymentTransactionsUseCase: FindBusinessPaymentTransactionsUseCase;

  @Inject(IFindTargetPaymentTransactionUseCase)
  public readonly findTargetPaymentTransactionUseCase: FindTargetPaymentTransactionUseCase;

  @Inject(ICapturePaymentUseCase)
  public readonly capturePaymentUseCase: CapturePaymentUseCase;

  @Inject(ICancelPaymentUseCase)
  public readonly cancelPaymentUseCase: CancelPaymentUseCase;

  @Inject(IRefundPaymentUseCase)
  public readonly refundPaymentUseCase: RefundPaymentUseCase;

  @Inject(IGetPublicPaymentStatusUseCase)
  public readonly getPublicPaymentStatusUseCase: GetPublicPaymentStatusUseCase;

  @Inject(IRetryBookingPaymentUseCase)
  public readonly retryBookingPaymentUseCase: RetryBookingPaymentUseCase;
}

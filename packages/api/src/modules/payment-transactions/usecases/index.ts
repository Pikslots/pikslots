import { Provider } from '@nestjs/common';
import {
  ICancelPaymentUseCase,
  ICapturePaymentUseCase,
  IExpirePaymentHoldUseCase,
  IFindBusinessPaymentTransactionsUseCase,
  IFindTargetPaymentTransactionUseCase,
  IGetPublicPaymentStatusUseCase,
  IHandlePaymentWebhookUseCase,
  IRefundPaymentUseCase,
  IRetryBookingPaymentUseCase,
  IStartBookingPaymentUseCase,
  ISyncPaymentUseCase,
} from '@pikslots/domain';
import {
  ExpirePaymentHoldUseCaseImpl,
  GetPublicPaymentStatusUseCaseImpl,
  HandlePaymentWebhookUseCaseImpl,
  RetryBookingPaymentUseCaseImpl,
  StartBookingPaymentUseCaseImpl,
  SyncPaymentUseCaseImpl,
} from './booking.payment.usecases.impl';
import {
  CancelPaymentUseCaseImpl,
  CapturePaymentUseCaseImpl,
  FindBusinessPaymentTransactionsUseCaseImpl,
  FindTargetPaymentTransactionUseCaseImpl,
  RefundPaymentUseCaseImpl,
} from './payment.management.usecases.impl';

export const PAYMENT_TRANSACTION_USECASES: Provider[] = [
  {
    provide: IStartBookingPaymentUseCase,
    useClass: StartBookingPaymentUseCaseImpl,
  },
  {
    provide: IRetryBookingPaymentUseCase,
    useClass: RetryBookingPaymentUseCaseImpl,
  },
  {
    provide: IGetPublicPaymentStatusUseCase,
    useClass: GetPublicPaymentStatusUseCaseImpl,
  },
  { provide: ISyncPaymentUseCase, useClass: SyncPaymentUseCaseImpl },
  {
    provide: IHandlePaymentWebhookUseCase,
    useClass: HandlePaymentWebhookUseCaseImpl,
  },
  {
    provide: IExpirePaymentHoldUseCase,
    useClass: ExpirePaymentHoldUseCaseImpl,
  },
  {
    provide: IFindBusinessPaymentTransactionsUseCase,
    useClass: FindBusinessPaymentTransactionsUseCaseImpl,
  },
  {
    provide: IFindTargetPaymentTransactionUseCase,
    useClass: FindTargetPaymentTransactionUseCaseImpl,
  },
  { provide: ICapturePaymentUseCase, useClass: CapturePaymentUseCaseImpl },
  { provide: ICancelPaymentUseCase, useClass: CancelPaymentUseCaseImpl },
  { provide: IRefundPaymentUseCase, useClass: RefundPaymentUseCaseImpl },
];

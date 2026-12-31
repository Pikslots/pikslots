import { Module } from '@nestjs/common';
import {
  IPaymentRefundRepository,
  IPaymentTransactionRepository,
} from '@pikslots/domain';
import { AuditLogInterceptor } from '../../shared/audit-log/audit.log.interceptor';
import { BookingModule } from '../booking/booking.module';
import { BusinessModule } from '../business/business.module';
import { ClassSessionModule } from '../class-session/class.session.module';
import { PaymentProvidersModule } from '../payment-providers/payment.providers.module';
import { PaymentSettingsModule } from '../payment-settings/payment.settings.module';
import { UserModule } from '../user/user.module';
import { PaymentTransactionsProcessor } from './events/payment.transactions.processor';
import { PaymentTransactionsUseCasesFactory } from './factory/payment.transactions.usecases.factory';
import { PaymentTransactionsController } from './payment.transactions.controller';
import { PublicPaymentTransactionsController } from './public.payment.transactions.controller';
import { PaymentRefundRepositoryImpl } from './repository/payment.refund.repository.impl';
import { PaymentTargetRepository } from './repository/payment.target.repository';
import { PaymentTransactionRepositoryImpl } from './repository/payment.transaction.repository.impl';
import { PaymentTransactionsSchedulers } from './schedulers/payment.transactions.schedulers';
import { IBookingPayments } from './services/booking.payments.port';
import { BookingPaymentsService } from './services/booking.payments.service';
import { PaymentCheckoutService } from './services/payment.checkout.service';
import { PaymentSyncService } from './services/payment.sync.service';
import { PaymentTransactionNotifier } from './services/payment.transaction.notifier';
import { PAYMENT_TRANSACTION_USECASES } from './usecases';

/**
 * The payment transactions taken on the booking page (issue #194), their
 * refunds, YooKassa's notifications, the slot hold and reconciliation.
 */
@Module({
  imports: [
    BookingModule,
    BusinessModule,
    ClassSessionModule,
    UserModule,
    PaymentProvidersModule,
    PaymentSettingsModule,
  ],
  controllers: [
    PaymentTransactionsController,
    PublicPaymentTransactionsController,
  ],
  providers: [
    {
      provide: IPaymentTransactionRepository,
      useClass: PaymentTransactionRepositoryImpl,
    },
    {
      provide: IPaymentRefundRepository,
      useClass: PaymentRefundRepositoryImpl,
    },
    PaymentTargetRepository,
    PaymentTransactionNotifier,
    PaymentSyncService,
    PaymentCheckoutService,
    BookingPaymentsService,
    { provide: IBookingPayments, useExisting: BookingPaymentsService },
    ...PAYMENT_TRANSACTION_USECASES,
    PaymentTransactionsUseCasesFactory,
    PaymentTransactionsProcessor,
    PaymentTransactionsSchedulers,
    AuditLogInterceptor,
  ],
  // the booking page starts a booking's payment when the booking is made
  exports: [IBookingPayments],
})
export class PaymentTransactionsModule {}

import { Module } from '@nestjs/common';
import { IPaymentSettingsRepository } from '@pikslots/domain';
import { AuditLogInterceptor } from '../../shared/audit-log/audit.log.interceptor';
import { BusinessModule } from '../business/business.module';
import { PaymentProvidersModule } from '../payment-providers/payment.providers.module';
import { PaymentSettingsUseCasesFactory } from './factory/payment.settings.usecases.factory';
import { PaymentSettingsController } from './payment.settings.controller';
import { PublicPaymentSettingsController } from './public.payment.settings.controller';
import { PaymentSettingsRepositoryImpl } from './repository/payment.settings.repository.impl';
import { PAYMENT_SETTINGS_USECASES } from './usecases';

/**
 * How a business's booking page takes payments: required or optional, full
 * price or a deposit, the slot hold and the receipts. Payments are only on
 * while a working provider is connected.
 */
@Module({
  imports: [BusinessModule, PaymentProvidersModule],
  controllers: [PaymentSettingsController, PublicPaymentSettingsController],
  providers: [
    {
      provide: IPaymentSettingsRepository,
      useClass: PaymentSettingsRepositoryImpl,
    },
    ...PAYMENT_SETTINGS_USECASES,
    PaymentSettingsUseCasesFactory,
    AuditLogInterceptor,
  ],
  exports: [IPaymentSettingsRepository],
})
export class PaymentSettingsModule {}

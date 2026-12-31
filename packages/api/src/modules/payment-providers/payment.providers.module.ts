import { Module } from '@nestjs/common';
import {
  IPaymentProviderRepository,
  IPaymentSettingsRepository,
} from '@pikslots/domain';
import { AuditLogInterceptor } from '../../shared/audit-log/audit.log.interceptor';
import { BusinessModule } from '../business/business.module';
import { PaymentSettingsRepositoryImpl } from '../payment-settings/repository/payment.settings.repository.impl';
import { UserModule } from '../user/user.module';
import { PaymentProvidersProcessor } from './events/payment.providers.processor';
import { PaymentProvidersUseCasesFactory } from './factory/payment.providers.usecases.factory';
import { PaymentProvidersController } from './payment.providers.controller';
import { PublicPaymentProvidersController } from './public.payment.providers.controller';
import { PaymentProviderRepositoryImpl } from './repository/payment.provider.repository.impl';
import { PaymentProvidersSchedulers } from './schedulers/payment.providers.schedulers';
import { PaymentCredentialsService } from './services/payment.credentials.service';
import { PaymentOwnerNotifier } from './services/payment.owner.notifier';
import { PAYMENT_PROVIDER_USECASES } from './usecases';

/**
 * A business's payment provider: connecting its YooKassa shop (API key or
 * partner OAuth), the encrypted credentials, and the token expiry checks.
 * The calls to YooKassa itself are in the global PaymentProvidersSharedModule
 * (src/shared/payment-providers).
 */
@Module({
  imports: [BusinessModule, UserModule],
  controllers: [PaymentProvidersController, PublicPaymentProvidersController],
  providers: [
    {
      provide: IPaymentProviderRepository,
      useClass: PaymentProviderRepositoryImpl,
    },
    // Disconnecting turns online payments off. Only the repository is used
    // here, not the settings module, which itself depends on this one.
    {
      provide: IPaymentSettingsRepository,
      useClass: PaymentSettingsRepositoryImpl,
    },
    PaymentCredentialsService,
    PaymentOwnerNotifier,
    ...PAYMENT_PROVIDER_USECASES,
    PaymentProvidersUseCasesFactory,
    PaymentProvidersProcessor,
    PaymentProvidersSchedulers,
    AuditLogInterceptor,
  ],
  exports: [
    IPaymentProviderRepository,
    PaymentCredentialsService,
    PaymentOwnerNotifier,
  ],
})
export class PaymentProvidersModule {}

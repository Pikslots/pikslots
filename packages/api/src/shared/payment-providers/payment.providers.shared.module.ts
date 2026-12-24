import { Global, Module } from '@nestjs/common';
import { PaymentProviderRegistry } from './payment.provider.registry';
import { YooKassaService } from './yookassa/yookassa.service';

/**
 * The clients for each payment provider's API. Global: any module that takes
 * payments injects PaymentProviderRegistry and picks a provider by name.
 */
@Global()
@Module({
  providers: [YooKassaService, PaymentProviderRegistry],
  exports: [PaymentProviderRegistry],
})
export class PaymentProvidersSharedModule {}

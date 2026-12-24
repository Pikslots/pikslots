import { Injectable } from '@nestjs/common';
import type { PaymentProviderName } from '@pikslots/domain';
import type { PaymentProviderService } from './payment.provider.service';
import { YooKassaService } from './yookassa/yookassa.service';

/**
 * The service for each provider. Adding a provider: implement
 * PaymentProviderService, provide it in PaymentProvidersSharedModule and add
 * it to the map below.
 */
@Injectable()
export class PaymentProviderRegistry {
  private readonly services: {
    [N in PaymentProviderName]: PaymentProviderService;
  };

  constructor(yookassa: YooKassaService) {
    this.services = { yookassa };
  }

  get(name: PaymentProviderName): PaymentProviderService {
    return this.services[name];
  }
}

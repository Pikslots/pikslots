import { Provider } from '@nestjs/common';
import {
  ICompleteOAuthConnectUseCase,
  IConnectWithApiKeyUseCase,
  IDisconnectPaymentProviderUseCase,
  IGetPaymentProviderSetupUseCase,
  IStartOAuthConnectUseCase,
} from '@pikslots/domain';
import {
  CompleteOAuthConnectUseCaseImpl,
  ConnectWithApiKeyUseCaseImpl,
  DisconnectPaymentProviderUseCaseImpl,
  GetPaymentProviderSetupUseCaseImpl,
  StartOAuthConnectUseCaseImpl,
} from './payment.provider.usecases.impl';

export const PAYMENT_PROVIDER_USECASES: Provider[] = [
  {
    provide: IGetPaymentProviderSetupUseCase,
    useClass: GetPaymentProviderSetupUseCaseImpl,
  },
  {
    provide: IConnectWithApiKeyUseCase,
    useClass: ConnectWithApiKeyUseCaseImpl,
  },
  {
    provide: IStartOAuthConnectUseCase,
    useClass: StartOAuthConnectUseCaseImpl,
  },
  {
    provide: ICompleteOAuthConnectUseCase,
    useClass: CompleteOAuthConnectUseCaseImpl,
  },
  {
    provide: IDisconnectPaymentProviderUseCase,
    useClass: DisconnectPaymentProviderUseCaseImpl,
  },
];

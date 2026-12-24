import { Inject, Injectable } from '@nestjs/common';
import {
  ICompleteOAuthConnectUseCase,
  IConnectWithApiKeyUseCase,
  IDisconnectPaymentProviderUseCase,
  IGetPaymentProviderSetupUseCase,
  IStartOAuthConnectUseCase,
} from '@pikslots/domain';
import type {
  CompleteOAuthConnectUseCase,
  ConnectWithApiKeyUseCase,
  DisconnectPaymentProviderUseCase,
  GetPaymentProviderSetupUseCase,
  StartOAuthConnectUseCase,
} from '@pikslots/domain';

@Injectable()
export class PaymentProvidersUseCasesFactory {
  @Inject(IGetPaymentProviderSetupUseCase)
  public readonly getPaymentProviderSetupUseCase: GetPaymentProviderSetupUseCase;

  @Inject(IConnectWithApiKeyUseCase)
  public readonly connectWithApiKeyUseCase: ConnectWithApiKeyUseCase;

  @Inject(IStartOAuthConnectUseCase)
  public readonly startOAuthConnectUseCase: StartOAuthConnectUseCase;

  @Inject(ICompleteOAuthConnectUseCase)
  public readonly completeOAuthConnectUseCase: CompleteOAuthConnectUseCase;

  @Inject(IDisconnectPaymentProviderUseCase)
  public readonly disconnectPaymentProviderUseCase: DisconnectPaymentProviderUseCase;
}

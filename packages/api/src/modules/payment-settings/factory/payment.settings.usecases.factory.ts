import { Inject, Injectable } from '@nestjs/common';
import {
  IGetPaymentSettingsUseCase,
  IUpdatePaymentSettingsUseCase,
} from '@pikslots/domain';
import type {
  GetPaymentSettingsUseCase,
  UpdatePaymentSettingsUseCase,
} from '@pikslots/domain';

@Injectable()
export class PaymentSettingsUseCasesFactory {
  @Inject(IGetPaymentSettingsUseCase)
  public readonly getPaymentSettingsUseCase: GetPaymentSettingsUseCase;

  @Inject(IUpdatePaymentSettingsUseCase)
  public readonly updatePaymentSettingsUseCase: UpdatePaymentSettingsUseCase;
}

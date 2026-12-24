import { Provider } from '@nestjs/common';
import {
  IGetPaymentSettingsUseCase,
  IUpdatePaymentSettingsUseCase,
} from '@pikslots/domain';
import {
  GetPaymentSettingsUseCaseImpl,
  UpdatePaymentSettingsUseCaseImpl,
} from './payment.settings.usecases.impl';

export const PAYMENT_SETTINGS_USECASES: Provider[] = [
  {
    provide: IGetPaymentSettingsUseCase,
    useClass: GetPaymentSettingsUseCaseImpl,
  },
  {
    provide: IUpdatePaymentSettingsUseCase,
    useClass: UpdatePaymentSettingsUseCaseImpl,
  },
];

import { Provider } from '@nestjs/common';
import {
  IDeleteSessionUseCase,
  IGetCurrentSessionUseCase,
  IGetSessionUseCase,
} from '@pikslots/domain';
import { DeleteSessionUseCaseImpl } from './delete.session.usecase.impl';
import { GetCurrentSessionUseCaseImpl } from './get.current.session.usecase.impl';
import { GetSessionUseCaseImpl } from './get.session.usecase.impl';

export const SESSION_USECASES: Provider[] = [
  {
    useClass: GetCurrentSessionUseCaseImpl,
    provide: IGetCurrentSessionUseCase,
  },
  {
    useClass: GetSessionUseCaseImpl,
    provide: IGetSessionUseCase,
  },
  {
    useClass: DeleteSessionUseCaseImpl,
    provide: IDeleteSessionUseCase,
  },
];

import { Inject, Injectable } from '@nestjs/common';
import {
  IDeleteSessionUseCase,
  IGetCurrentSessionUseCase,
  IGetSessionUseCase,
} from '@pikslots/domain';
import type {
  DeleteSessionUseCase,
  GetCurrentSessionUseCase,
  GetSessionUseCase,
} from '@pikslots/domain';

@Injectable()
export class SessionUsecasesFactory {
  @Inject(IGetCurrentSessionUseCase)
  public readonly getCurrentSessionUsecase: GetCurrentSessionUseCase;

  @Inject(IGetSessionUseCase)
  public readonly getSessionUsecase: GetSessionUseCase;

  @Inject(IDeleteSessionUseCase)
  public readonly deleteSessionUsecase: DeleteSessionUseCase;
}

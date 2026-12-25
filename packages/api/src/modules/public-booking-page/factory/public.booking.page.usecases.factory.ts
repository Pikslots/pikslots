import { Inject, Injectable } from '@nestjs/common';
import {
  ICustomerCancelBookingUseCase,
  ICustomerFindBookingUseCase,
  ICustomerRequestBookingCodeUseCase,
  ICustomerRescheduleBookingUseCase,
  IFindBookingPageDetailsByBusinessSlugUseCase,
  IFindPublicClassSessionsUseCase,
  IRegisterPublicBookingUseCase,
  IRegisterPublicClassBookingUseCase,
} from '@pikslots/domain';
import type {
  CustomerCancelBookingUseCase,
  CustomerFindBookingUseCase,
  CustomerRequestBookingCodeUseCase,
  CustomerRescheduleBookingUseCase,
  FindBookingPageDetailsByBusinessSlugUseCase,
  FindPublicClassSessionsUseCase,
  RegisterPublicBookingUseCase,
  RegisterPublicClassBookingUseCase,
} from '@pikslots/domain';

@Injectable()
export class PublicBookingPageUseCaseFactory {
  @Inject(IFindBookingPageDetailsByBusinessSlugUseCase)
  public readonly findBookingPageDetailsByBusinessUseCase: FindBookingPageDetailsByBusinessSlugUseCase;

  @Inject(IRegisterPublicBookingUseCase)
  public readonly registerPublicBookingUseCase: RegisterPublicBookingUseCase;

  @Inject(IFindPublicClassSessionsUseCase)
  public readonly findPublicClassSessionsUseCase: FindPublicClassSessionsUseCase;

  @Inject(IRegisterPublicClassBookingUseCase)
  public readonly registerPublicClassBookingUseCase: RegisterPublicClassBookingUseCase;

  @Inject(ICustomerFindBookingUseCase)
  public readonly customerFindBookingUseCase: CustomerFindBookingUseCase;

  @Inject(ICustomerRequestBookingCodeUseCase)
  public readonly customerRequestBookingCodeUseCase: CustomerRequestBookingCodeUseCase;

  @Inject(ICustomerCancelBookingUseCase)
  public readonly customerCancelBookingUseCase: CustomerCancelBookingUseCase;

  @Inject(ICustomerRescheduleBookingUseCase)
  public readonly customerRescheduleBookingUseCase: CustomerRescheduleBookingUseCase;
}

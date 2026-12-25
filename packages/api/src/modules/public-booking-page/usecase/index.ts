import { Provider } from '@nestjs/common';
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
import { FindPublicClassSessionsUseCaseImpl } from './find.public.class.sessions.usecase.impl';
import { RegisterPublicClassBookingUseCaseImpl } from './register.public.class.booking.usecase.impl';
import { FindBookingPageDetailsByBusinessSlugUseCaseImpl } from './find.booking.page.details.by.business.slug.usecase.impl';
import { RegisterPublicBookingUseCaseImpl } from './register.public.booking.usecase.impl';
import { CustomerCancelBookingUseCaseImpl } from './customer.cancel.booking.usecase.impl';
import { CustomerFindBookingUseCaseImpl } from './customer.find.booking.usecase.impl';
import { CustomerRequestBookingCodeUseCaseImpl } from './customer.request.booking.code.usecase.impl';
import { CustomerRescheduleBookingUseCaseImpl } from './customer.reschedule.booking.usecase.impl';

export const PUBLIC_BOOKING_PAGE_USECASES: Provider[] = [
  {
    useClass: FindBookingPageDetailsByBusinessSlugUseCaseImpl,
    provide: IFindBookingPageDetailsByBusinessSlugUseCase,
  },
  {
    useClass: RegisterPublicBookingUseCaseImpl,
    provide: IRegisterPublicBookingUseCase,
  },
  {
    useClass: FindPublicClassSessionsUseCaseImpl,
    provide: IFindPublicClassSessionsUseCase,
  },
  {
    useClass: RegisterPublicClassBookingUseCaseImpl,
    provide: IRegisterPublicClassBookingUseCase,
  },
  {
    useClass: CustomerFindBookingUseCaseImpl,
    provide: ICustomerFindBookingUseCase,
  },
  {
    useClass: CustomerRequestBookingCodeUseCaseImpl,
    provide: ICustomerRequestBookingCodeUseCase,
  },
  {
    useClass: CustomerCancelBookingUseCaseImpl,
    provide: ICustomerCancelBookingUseCase,
  },
  {
    useClass: CustomerRescheduleBookingUseCaseImpl,
    provide: ICustomerRescheduleBookingUseCase,
  },
];

import { Module } from '@nestjs/common';
import { PublicBookingPageController } from './public.booking.page.controller';
import { PublicBookingPageRepositoryImpl } from './repository/public.booking.page.repository.impl';
import { IPublicBookingPageRepository } from '@pikslots/domain';
import { PublicBookingPageUseCaseFactory } from './factory/public.booking.page.usecases.factory';
import { PUBLIC_BOOKING_PAGE_USECASES } from './usecase';
import { BookingModule } from '../booking/booking.module';
import { BusinessModule } from '../business/business.module';
import { ClassSessionModule } from '../class-session/class.session.module';
import { CustomerModule } from '../customer/customer.module';
import { ServiceModule } from '../service/service.module';
import { UserModule } from '../user/user.module';
import { PaymentTransactionsModule } from '../payment-transactions/payment.transactions.module';
import { CustomerManageBookingLoader } from './usecase/customer.manage.booking.loader';
import { CustomerManageBookingNotifications } from './usecase/customer.manage.booking.notifications';
import { ServiceUserAssignmentModule } from '../service-user-assignment/service.user.assignment.module';

@Module({
  imports: [
    BookingModule,
    BusinessModule,
    ClassSessionModule,
    CustomerModule,
    ServiceModule,
    ServiceUserAssignmentModule,
    UserModule,
    PaymentTransactionsModule,
  ],
  controllers: [PublicBookingPageController],
  providers: [
    {
      provide: IPublicBookingPageRepository,
      useClass: PublicBookingPageRepositoryImpl,
    },
    PublicBookingPageUseCaseFactory,
    CustomerManageBookingLoader,
    CustomerManageBookingNotifications,
    ...PUBLIC_BOOKING_PAGE_USECASES,
  ],
})
export class PublicBookingPage {}

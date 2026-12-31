import { Module } from '@nestjs/common';
import { BookingUseCasesFactory } from './factory/booking.usecases.factory';
import { BOOKING_USECASES } from './usecases';
import { BookingRepositoryImpl } from './repository/booking.repository.impl';
import { IBookingRepository } from '@pikslots/domain';
import { BookingController } from './booking.controller';
import { BusinessModule } from '../business/business.module';
import { CustomerModule } from '../customer/customer.module';
import { UserModule } from '../user/user.module';
import { ServiceModule } from '../service/service.module';
import { BookingReminderScheduler } from './schedulers/booking.reminder.scheduler';
import { BookingTeamNotificationProcessor } from './events/booking.team.notification.processor';
import { BookingCustomerNotificationProcessor } from './events/booking.customer.notification.processor';
import { BookingReminderProcessor } from './events/booking.reminder.processor';
import { AuditLogInterceptor } from '../../shared/audit-log/audit.log.interceptor';
import { CustomerManageBookingTokenService } from '../../shared/customer-manage-booking/customer.manage.booking.token.service';

@Module({
  imports: [BusinessModule, CustomerModule, UserModule, ServiceModule],
  controllers: [BookingController],
  providers: [
    BookingUseCasesFactory,
    ...BOOKING_USECASES,
    { useClass: BookingRepositoryImpl, provide: IBookingRepository },
    BookingReminderScheduler,
    BookingTeamNotificationProcessor,
    BookingCustomerNotificationProcessor,
    BookingReminderProcessor,
    AuditLogInterceptor,
    CustomerManageBookingTokenService,
  ],
  exports: [IBookingRepository, CustomerManageBookingTokenService],
})
export class BookingModule {}

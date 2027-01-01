import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { PikslotsConfigModule } from './shared/config/pikslots.config.module';
import { PikslotsDatabaseModule } from './shared/database/pikslots.database.module';
import { UserModule } from './modules/user/user.module';
import { PikslotsSecurityModule } from './shared/security/pikslots.security.module';
import { BusinessModule } from './modules/business/business.module';
import { PikslotsQueueModule } from './shared/queue/pikslots.queue.module';
import { AssignmentSyncModule } from './shared/queue/sync/assignment.sync.module';
import { PikslotEmailModule } from './shared/email/pikslot.email.module';
import { PikslotCacheModule } from './shared/cache/pikslot.cache.module';
import { PikslotsRateLimitModule } from './shared/rate-limit/rate.limit.module';
import { ServiceModule } from './modules/service/service.module';
import { ServiceGroupModule } from './modules/service-group/service.group.module';
import { ServiceGroupAssignmentModule } from './modules/service-group-assignment/service.group.assignment.module';
import { ServiceUserAssignmentModule } from './modules/service-user-assignment/service.user.assignment.module';
import { ClassModule } from './modules/class/class.module';
import { ClassGroupModule } from './modules/class-group/class.group.module';
import { ClassGroupAssignmentModule } from './modules/class-group-assignment/class.group.assignment.module';
import { ClassSessionModule } from './modules/class-session/class.session.module';
import { CustomerModule } from './modules/customer/customer.module';
import { TimeoffModule } from './modules/timeoff/timeoff.module';
import { BookingModule } from './modules/booking/booking.module';
import { BreakModule } from './modules/break/break.module';
import { PaymentProvidersSharedModule } from './shared/payment-providers/payment.providers.shared.module';
import { PikslotS3Module } from './shared/s3/s3.module';
import { PublicBookingPage } from './modules/public-booking-page/public.booking.page.module';
import { OnboardingModule } from './modules/onboarding/onboarding.module';
import { HealtController } from './health.controller';
import { AuditLogModule } from './modules/audit-log/audit.log.module';
import { SessionModule } from './modules/session/session.module';
import { SessionVerifcationMiddleware } from './shared/security/middleware/session.verifcation.middleware';
import { PikslotsRealtimeModule } from './shared/realtime/pikslots.realtime.module';
import { NotificationModule } from './modules/notification/notification.module';
import { ReviewModule } from './modules/review/review.module';
import { PaymentProvidersModule } from './modules/payment-providers/payment.providers.module';
import { PaymentSettingsModule } from './modules/payment-settings/payment.settings.module';
import { PaymentTransactionsModule } from './modules/payment-transactions/payment.transactions.module';

@Module({
  imports: [
    PikslotsSecurityModule,
    PikslotsConfigModule,
    PikslotsDatabaseModule, // also runs the migrations
    ScheduleModule.forRoot(),
    PikslotsQueueModule,
    AssignmentSyncModule,
    PikslotEmailModule,
    PikslotCacheModule,
    PikslotsRateLimitModule,
    PikslotS3Module,
    PaymentProvidersSharedModule,
    PikslotsRealtimeModule,

    // domain modules
    UserModule,
    BusinessModule,
    ServiceModule,
    ServiceGroupModule,
    ServiceGroupAssignmentModule,
    ServiceUserAssignmentModule,
    ClassModule,
    ClassGroupModule,
    ClassGroupAssignmentModule,
    ClassSessionModule,
    CustomerModule,
    TimeoffModule,
    BookingModule,
    BreakModule,
    PublicBookingPage,
    OnboardingModule,
    AuditLogModule,
    SessionModule,
    NotificationModule,
    ReviewModule,
    PaymentProvidersModule,
    PaymentSettingsModule,
    PaymentTransactionsModule,
  ],
  controllers: [HealtController],
  providers: [],
})
export class PikslotsAppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(SessionVerifcationMiddleware).forRoutes('*');
  }
}

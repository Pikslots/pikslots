import { BookingRepositoryImpl } from '../booking/repository/booking.repository.impl';
import { Module } from '@nestjs/common';
import { UserRepositoryImpl } from './repository/user.repository.impl';
import { IBookingRepository, IUserRepository } from '@pikslots/domain';
import { UserController } from './user.controller';
import { USER_USECASES } from './usecases';
import { UserUsecasesFactory } from './factory/user.usecases.factory';
import { USER_EVENTS } from './events';
import { SessionModule } from '../session/session.module';
import { BusinessModule } from '../business/business.module';
import { TeamMemberAvailabilityService } from './services/team.member.availability.service';
import { TeamMemberSlotsService } from './services/team.member.slots.service';
import { AuditLogInterceptor } from '../../shared/audit-log/audit.log.interceptor';

@Module({
  imports: [SessionModule, BusinessModule],
  controllers: [UserController],
  providers: [
    { useClass: UserRepositoryImpl, provide: IUserRepository },
    { useClass: BookingRepositoryImpl, provide: IBookingRepository }, // to refuse a delete while there are upcoming bookings
    ...USER_USECASES,
    UserUsecasesFactory,
    ...USER_EVENTS,
    AuditLogInterceptor,
    TeamMemberAvailabilityService,
    TeamMemberSlotsService,
  ],
  exports: [
    IUserRepository,
    TeamMemberAvailabilityService,
    TeamMemberSlotsService,
  ],
})
export class UserModule {}

import { Module } from '@nestjs/common';
import { UserRepositoryImpl } from './repository/user.repository.impl';
import { IUserRepository } from '@pikslots/domain';
import { UserController } from './user.controller';
import { USER_USECASES } from './usecases';
import { UserUsecasesFactory } from './factory/user.usecases.factory';
import { USER_EVENTS } from './events';
import { SessionModule } from '../session/session.module';
import { BusinessModule } from '../business/business.module';
import { TeamMemberAvailabilityService } from './services/team.member.availability.service';
import { AuditLogInterceptor } from '../../shared/audit-log/audit.log.interceptor';

@Module({
  imports: [SessionModule, BusinessModule],
  controllers: [UserController],
  providers: [
    { useClass: UserRepositoryImpl, provide: IUserRepository },
    ...USER_USECASES,
    UserUsecasesFactory,
    ...USER_EVENTS,
    AuditLogInterceptor,
    TeamMemberAvailabilityService,
  ],
  exports: [IUserRepository, TeamMemberAvailabilityService],
})
export class UserModule {}

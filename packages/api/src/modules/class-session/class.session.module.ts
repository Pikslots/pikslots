import { Module } from '@nestjs/common';
import { IClassSessionRepository } from '@pikslots/domain';
import { AuditLogInterceptor } from '../../shared/audit-log/audit.log.interceptor';
import { ClassModule } from '../class/class.module';
import { UserModule } from '../user/user.module';
import { ClassSessionController } from './class.session.controller';
import { ClassSessionUseCasesFactory } from './factory/class.session.usecases.factory';
import { ClassSessionRepositoryImpl } from './repository/class.session.repository.impl';
import { CLASS_SESSION_USECASES } from './usecases';
import { ClassSessionGuestNotifications } from './events/class.session.guest.notifications.helper';

@Module({
  imports: [ClassModule, UserModule],
  controllers: [ClassSessionController],
  providers: [
    ClassSessionUseCasesFactory,
    ...CLASS_SESSION_USECASES,
    ClassSessionGuestNotifications,
    { useClass: ClassSessionRepositoryImpl, provide: IClassSessionRepository },
    AuditLogInterceptor,
  ],
  exports: [IClassSessionRepository],
})
export class ClassSessionModule {}

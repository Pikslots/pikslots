import { Module } from '@nestjs/common';
import { TimeOffController } from './timeoff.controller';
import { TimeOffRepositoryImpl } from './repository/timeoff.repository.impl';
import { ITimeoffRepository } from '@pikslots/domain';
import { TimeoffUsecasesFactory } from './factory/timeoff.usecases.factory';
import { TIMEOFF_USECASES } from './usecases';
import { UserModule } from '../user/user.module';
import { AuditLogInterceptor } from '../audit-log/interceptors/audit.log.interceptor';

@Module({
  imports: [UserModule],
  controllers: [TimeOffController],
  providers: [
    TimeoffUsecasesFactory,
    ...TIMEOFF_USECASES,
    {
      provide: ITimeoffRepository,
      useClass: TimeOffRepositoryImpl,
    },
    AuditLogInterceptor,
  ],
})
export class TimeoffModule {}

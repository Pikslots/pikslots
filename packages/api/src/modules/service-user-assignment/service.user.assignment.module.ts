import { Module } from '@nestjs/common';
import { ServiceUserAssignmentController } from './service.user.assignment.controller';
import { ServiceUserAssignmentUseCasesFactory } from './factory/service.user.assignment.usecases.factory';
import { SERVICE_USER_ASSIGNMENT_USECASES } from './usecases';
import { ServiceUserAssignmentRepositoryImpl } from './repository/service.user.assignment.repository.impl';
import { IServiceUserAssignmentRepository } from '@pikslots/domain';
import { SERVICE_USER_ASSIGNMENT_EVENTS } from './events';
import { UserModule } from '../user/user.module';
import { ServiceModule } from '../service/service.module';
import { AuditLogInterceptor } from '../../shared/audit-log/audit.log.interceptor';

@Module({
  imports: [UserModule, ServiceModule],
  controllers: [ServiceUserAssignmentController],
  providers: [
    ServiceUserAssignmentUseCasesFactory,
    ...SERVICE_USER_ASSIGNMENT_USECASES,
    ...SERVICE_USER_ASSIGNMENT_EVENTS,
    {
      useClass: ServiceUserAssignmentRepositoryImpl,
      provide: IServiceUserAssignmentRepository,
    },
    AuditLogInterceptor,
  ],
  exports: [IServiceUserAssignmentRepository],
})
export class ServiceUserAssignmentModule {}

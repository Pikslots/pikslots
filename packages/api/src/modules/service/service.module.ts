import { BookingRepositoryImpl } from '../booking/repository/booking.repository.impl';
import { Module } from '@nestjs/common';
import { ServiceController } from './service.controller';
import { ServiceUseCasesFactory } from './factory/service.usecases.factory';
import { SERVICE_USECASES } from './usecases';
import { ServiceRepositoryImpl } from './repository/service.repository.impl';
import {
  IServiceGroupRepository,
  IServiceRepository,
  IUserRepository,
  IBookingRepository,
} from '@pikslots/domain';
import { ServiceGroupRepositoryImpl } from '../service-group/repository/service.group.repository.impl';
import { UserRepositoryImpl } from '../user/repository/user.repository.impl';
import { AuditLogInterceptor } from '../../shared/audit-log/audit.log.interceptor';

@Module({
  imports: [],
  controllers: [ServiceController],
  providers: [
    ServiceUseCasesFactory,
    ...SERVICE_USECASES,
    { useClass: ServiceRepositoryImpl, provide: IServiceRepository },
    { useClass: ServiceGroupRepositoryImpl, provide: IServiceGroupRepository }, // to check that referenced groups are in the service's business
    { useClass: UserRepositoryImpl, provide: IUserRepository }, // to check that assigned team members are in the service's business
    { useClass: BookingRepositoryImpl, provide: IBookingRepository }, // to refuse a delete while there are upcoming bookings
    AuditLogInterceptor,
  ],
  exports: [IServiceRepository],
})
export class ServiceModule {}

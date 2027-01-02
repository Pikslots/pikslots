import { Module } from '@nestjs/common';
import {
  IBookingRepository,
  IClassGroupRepository,
  IClassRepository,
} from '@pikslots/domain';
import { BookingRepositoryImpl } from '../booking/repository/booking.repository.impl';
import { ClassGroupRepositoryImpl } from '../class-group/repository/class.group.repository.impl';
import { ClassRepositoryImpl } from './repository/class.repository.impl';
import { ClassUseCasesFactory } from './factory/class.usecases.factory';
import { CLASS_USECASES } from './usecases';
import { ClassController } from './class.controller';
import { AuditLogInterceptor } from '../../shared/audit-log/audit.log.interceptor';

@Module({
  imports: [],
  controllers: [ClassController],
  providers: [
    ClassUseCasesFactory,
    ...CLASS_USECASES,
    { useClass: ClassRepositoryImpl, provide: IClassRepository },
    { useClass: ClassGroupRepositoryImpl, provide: IClassGroupRepository }, // to check that referenced groups are in the class's business
    { useClass: BookingRepositoryImpl, provide: IBookingRepository }, // to refuse a delete while guests are booked on an upcoming session
    AuditLogInterceptor,
  ],
  exports: [IClassRepository],
})
export class ClassModule {}

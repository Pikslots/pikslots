import { BookingRepositoryImpl } from '../booking/repository/booking.repository.impl';
import { Module } from '@nestjs/common';
import { CustomerController } from './customer.controller';
import { CustomerUseCasesFactory } from './factory/customer.usecases.factory';
import { CUSTOMER_USECASES } from './usecases';
import { CustomerRepositoryImpl } from './repository/customer.repository.impl';
import { CustomerImportRepositoryImpl } from './repository/customer.import.repository.impl';
import {
  ICustomerImportRepository,
  ICustomerRepository,
  IBookingRepository,
} from '@pikslots/domain';
import { AuditLogInterceptor } from '../../shared/audit-log/audit.log.interceptor';
import { CustomerImportProcessor } from './events/customer.import.processor';

@Module({
  imports: [],
  controllers: [CustomerController],
  providers: [
    CustomerUseCasesFactory,
    ...CUSTOMER_USECASES,
    { useClass: CustomerRepositoryImpl, provide: ICustomerRepository },
    { useClass: BookingRepositoryImpl, provide: IBookingRepository }, // to refuse a delete while there are upcoming bookings
    {
      useClass: CustomerImportRepositoryImpl,
      provide: ICustomerImportRepository,
    },
    CustomerImportProcessor,
    AuditLogInterceptor,
  ],
  exports: [ICustomerRepository],
})
export class CustomerModule {}

import { Module } from '@nestjs/common';
import { CustomerController } from './customer.controller';
import { CustomerUseCasesFactory } from './factory/customer.usecases.factory';
import { CUSTOMER_USECASES } from './usecases';
import { CustomerRepositoryImpl } from './repository/customer.repository.impl';
import { ICustomerRepository } from '@pikslots/domain';
import { AuditLogInterceptor } from '../audit-log/interceptors/audit.log.interceptor';

@Module({
  imports: [],
  controllers: [CustomerController],
  providers: [
    CustomerUseCasesFactory,
    ...CUSTOMER_USECASES,
    { useClass: CustomerRepositoryImpl, provide: ICustomerRepository },
    AuditLogInterceptor,
  ],
  exports: [ICustomerRepository],
})
export class CustomerModule {}

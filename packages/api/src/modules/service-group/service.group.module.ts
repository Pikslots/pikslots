import { Module } from '@nestjs/common';
import { ServiceGroupController } from './service.group.controller';
import { ServiceGroupUseCasesFactory } from './factory/service.group.usecases.factory';
import { SERVICE_GROUP_USECASES } from './usecases';
import { ServiceGroupRepositoryImpl } from './repository/service.group.repository.impl';
import { IServiceGroupRepository, IServiceRepository } from '@pikslots/domain';
import { ServiceRepositoryImpl } from '../service/repository/service.repository.impl';

@Module({
  controllers: [ServiceGroupController],
  providers: [
    ServiceGroupUseCasesFactory,
    ...SERVICE_GROUP_USECASES,
    { useClass: ServiceGroupRepositoryImpl, provide: IServiceGroupRepository },
    { useClass: ServiceRepositoryImpl, provide: IServiceRepository }, // to check that grouped services are in the group's business
  ],
  exports: [IServiceGroupRepository],
})
export class ServiceGroupModule {}

import { Module } from '@nestjs/common';
import { IClassGroupRepository, IClassRepository } from '@pikslots/domain';
import { ClassRepositoryImpl } from '../class/repository/class.repository.impl';
import { ClassGroupController } from './class.group.controller';
import { ClassGroupUseCasesFactory } from './factory/class.group.usecases.factory';
import { CLASS_GROUP_USECASES } from './usecases';
import { ClassGroupRepositoryImpl } from './repository/class.group.repository.impl';

@Module({
  controllers: [ClassGroupController],
  providers: [
    ClassGroupUseCasesFactory,
    ...CLASS_GROUP_USECASES,
    { useClass: ClassGroupRepositoryImpl, provide: IClassGroupRepository },
    { useClass: ClassRepositoryImpl, provide: IClassRepository }, // to check that grouped classes are in the group's business
  ],
  exports: [IClassGroupRepository],
})
export class ClassGroupModule {}

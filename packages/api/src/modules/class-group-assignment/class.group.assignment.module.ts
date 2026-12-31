import { Module } from '@nestjs/common';
import { IClassGroupAssignmentRepository } from '@pikslots/domain';
import { ClassGroupAssignmentController } from './class.group.assignment.controller';
import { ClassGroupAssignmentUseCasesFactory } from './factory/class.group.assignment.usecases.factory';
import { CLASS_GROUP_ASSIGNMENT_USECASES } from './usecases';
import { ClassGroupAssignmentRepositoryImpl } from './repository/class.group.assignment.repository.impl';

@Module({
  controllers: [ClassGroupAssignmentController],
  providers: [
    ClassGroupAssignmentUseCasesFactory,
    ...CLASS_GROUP_ASSIGNMENT_USECASES,
    {
      useClass: ClassGroupAssignmentRepositoryImpl,
      provide: IClassGroupAssignmentRepository,
    },
  ],
  exports: [IClassGroupAssignmentRepository],
})
export class ClassGroupAssignmentModule {}

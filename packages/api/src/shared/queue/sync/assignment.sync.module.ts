import { Module } from '@nestjs/common';
import { ServiceModule } from '../../../modules/service/service.module';
import { ServiceGroupModule } from '../../../modules/service-group/service.group.module';
import { ServiceUserAssignmentModule } from '../../../modules/service-user-assignment/service.user.assignment.module';
import { ServiceGroupAssignmentModule } from '../../../modules/service-group-assignment/service.group.assignment.module';
import { ClassModule } from '../../../modules/class/class.module';
import { ClassGroupModule } from '../../../modules/class-group/class.group.module';
import { ClassGroupAssignmentModule } from '../../../modules/class-group-assignment/class.group.assignment.module';
import { SyncAssignmentProcessor } from './sync.assignment.processor';
import { LegacySyncQueueMigrator } from './legacy.sync.queue.migrator';

@Module({
  imports: [
    ServiceModule,
    ServiceGroupModule,
    ServiceUserAssignmentModule,
    ServiceGroupAssignmentModule,
    ClassModule,
    ClassGroupModule,
    ClassGroupAssignmentModule,
  ],
  providers: [SyncAssignmentProcessor, LegacySyncQueueMigrator],
})
export class AssignmentSyncModule {}

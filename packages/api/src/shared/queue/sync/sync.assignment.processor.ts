import { Inject, Logger } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import {
  ClassGroupAssignment,
  IClassGroupAssignmentRepository,
  IClassGroupRepository,
  IClassRepository,
  IServiceGroupAssignmentRepository,
  IServiceGroupRepository,
  IServiceRepository,
  IServiceUserAssignmentRepository,
  ServiceGroupAssignment,
  ServiceUserAssignment,
} from '@pikslots/domain';
import type {
  ClassGroupAssignmentRepository,
  ClassGroupRepository,
  ClassRepository,
  ServiceGroupAssignmentRepository,
  ServiceGroupRepository,
  ServiceRepository,
  ServiceUserAssignmentRepository,
  SyncClassClassGroupsEvent,
  SyncClassGroupClassesEvent,
  SyncServiceGroupServicesEvent,
  SyncServiceServiceGroupsEvent,
  SyncServiceToUsersEvent,
} from '@pikslots/domain';
import { v7 as uuidv7 } from 'uuid';
import { PIKSLOT_EVENTS, SYNC_ASSIGNMENTS_QUEUE } from '../jobs/pikslot.events';

type AssignmentSyncJob = Job<unknown, void, string>;

@Processor(SYNC_ASSIGNMENTS_QUEUE)
export class SyncAssignmentProcessor extends WorkerHost {
  private readonly logger = new Logger(SyncAssignmentProcessor.name);

  constructor(
    @Inject(IServiceGroupAssignmentRepository)
    private readonly serviceGroupAssignmentRepository: ServiceGroupAssignmentRepository,
    @Inject(IServiceUserAssignmentRepository)
    private readonly serviceUserAssignmentRepository: ServiceUserAssignmentRepository,
    @Inject(IClassGroupAssignmentRepository)
    private readonly classGroupAssignmentRepository: ClassGroupAssignmentRepository,
    @Inject(IServiceRepository)
    private readonly serviceRepository: ServiceRepository,
    @Inject(IServiceGroupRepository)
    private readonly serviceGroupRepository: ServiceGroupRepository,
    @Inject(IClassRepository)
    private readonly classRepository: ClassRepository,
    @Inject(IClassGroupRepository)
    private readonly classGroupRepository: ClassGroupRepository,
  ) {
    super();
  }

  async process(job: AssignmentSyncJob): Promise<void> {
    switch (job.name) {
      case PIKSLOT_EVENTS.SERVICE_GROUP_ASSIGNMENT.SYNC_SERVICE_SERVICE_GROUPS:
        return this.syncServiceServiceGroups(
          job.data as SyncServiceServiceGroupsEvent,
        );
      case PIKSLOT_EVENTS.SERVICE_GROUP_ASSIGNMENT.SYNC_SERVICE_GROUP_SERVICES:
        return this.syncServiceGroupServices(
          job.data as SyncServiceGroupServicesEvent,
        );
      case PIKSLOT_EVENTS.SERVICE_USER_ASSIGNMENT.SYNC_SERVICE_TO_USERS:
        return this.syncServiceToUsers(job.data as SyncServiceToUsersEvent);
      case PIKSLOT_EVENTS.CLASS_GROUP_ASSIGNMENT.SYNC_CLASS_CLASS_GROUPS:
        return this.syncClassClassGroups(job.data as SyncClassClassGroupsEvent);
      case PIKSLOT_EVENTS.CLASS_GROUP_ASSIGNMENT.SYNC_CLASS_GROUP_CLASSES:
        return this.syncClassGroupClasses(
          job.data as SyncClassGroupClassesEvent,
        );
      default:
        this.logger.warn(`Ignoring unknown assignment sync job: ${job.name}`);
    }
  }

  private isCurrent(
    targetUpdatedAt: Date,
    jobUpdatedAt: string | undefined,
  ): boolean {
    if (!jobUpdatedAt) return true; // legacy job queued before updatedAt existed
    const jobTime = Date.parse(jobUpdatedAt);
    if (Number.isNaN(jobTime)) return true;
    return targetUpdatedAt.getTime() <= jobTime;
  }

  // (single) service --> sync --> service groups (multiple)
  private async syncServiceServiceGroups(
    data: SyncServiceServiceGroupsEvent,
  ): Promise<void> {
    const target = await this.serviceRepository.findById(data.serviceId);
    if (!target.ok) throw new Error(JSON.stringify(target.error));
    if (!target.value) return;
    if (!this.isCurrent(target.value.updatedAt, data.updatedAt)) return;

    const existingResult =
      await this.serviceGroupAssignmentRepository.findAllByService(
        data.serviceId,
      );
    if (!existingResult.ok)
      throw new Error(JSON.stringify(existingResult.error));

    const existingGroupIds = new Set(
      existingResult.value.map((a) => a.serviceGroupId),
    );
    const incomingGroupIds = new Set(data.serviceGroupIds);
    const newGroupIds = data.serviceGroupIds.filter(
      (id) => !existingGroupIds.has(id),
    );

    if (newGroupIds.length > 0) {
      const assignments = newGroupIds.map((serviceGroupId) =>
        ServiceGroupAssignment.create({
          id: uuidv7(),
          serviceId: data.serviceId,
          serviceGroupId,
          businessId: data.businessId,
          createdBy: data.assignedBy,
          updatedBy: data.assignedBy,
        }),
      );
      const saveResult =
        await this.serviceGroupAssignmentRepository.saveAll(assignments);
      if (!saveResult.ok) throw new Error(JSON.stringify(saveResult.error));
    }

    const toRemove = existingResult.value.filter(
      (a) => !incomingGroupIds.has(a.serviceGroupId) && !a.isDeleted,
    );
    for (const assignment of toRemove) {
      const deleteResult =
        await this.serviceGroupAssignmentRepository.deleteById(assignment.id);
      if (!deleteResult.ok) throw new Error(JSON.stringify(deleteResult.error));
    }
  }

  // (single) service group --> sync --> services (multiple)
  private async syncServiceGroupServices(
    data: SyncServiceGroupServicesEvent,
  ): Promise<void> {
    const target = await this.serviceGroupRepository.findById(
      data.serviceGroupId,
    );
    if (!target.ok) throw new Error(JSON.stringify(target.error));
    if (!target.value) return;
    if (!this.isCurrent(target.value.updatedAt, data.updatedAt)) return;

    const existingResult =
      await this.serviceGroupAssignmentRepository.findAllByServiceGroup(
        data.serviceGroupId,
      );
    if (!existingResult.ok)
      throw new Error(JSON.stringify(existingResult.error));

    const existingServiceIds = new Set(
      existingResult.value.map((a) => a.serviceId),
    );
    const incomingServiceIds = new Set(data.serviceIds);
    const newServiceIds = data.serviceIds.filter(
      (id) => !existingServiceIds.has(id),
    );

    if (newServiceIds.length > 0) {
      const assignments = newServiceIds.map((serviceId) =>
        ServiceGroupAssignment.create({
          id: uuidv7(),
          serviceId,
          serviceGroupId: data.serviceGroupId,
          businessId: data.businessId,
          createdBy: data.assignedBy,
          updatedBy: data.assignedBy,
        }),
      );
      const saveResult =
        await this.serviceGroupAssignmentRepository.saveAll(assignments);
      if (!saveResult.ok) throw new Error(JSON.stringify(saveResult.error));
    }

    const toRemove = existingResult.value.filter(
      (a) => !incomingServiceIds.has(a.serviceId) && !a.isDeleted,
    );
    for (const assignment of toRemove) {
      const deleteResult =
        await this.serviceGroupAssignmentRepository.deleteById(assignment.id);
      if (!deleteResult.ok) throw new Error(JSON.stringify(deleteResult.error));
    }
  }

  // (single) service --> sync --> users (multiple)
  private async syncServiceToUsers(
    data: SyncServiceToUsersEvent,
  ): Promise<void> {
    const target = await this.serviceRepository.findById(data.serviceId);
    if (!target.ok) throw new Error(JSON.stringify(target.error));
    if (!target.value) return;
    if (!this.isCurrent(target.value.updatedAt, data.updatedAt)) return;

    const existingResult =
      await this.serviceUserAssignmentRepository.findAllByService(
        data.serviceId,
      );
    if (!existingResult.ok)
      throw new Error(JSON.stringify(existingResult.error));

    const existingUserIds = new Set(existingResult.value.map((a) => a.userId));
    const incomingUserIds = new Set(data.userIds);
    const newUserIds = data.userIds.filter((id) => !existingUserIds.has(id));

    if (newUserIds.length > 0) {
      const assignments = newUserIds.map((userId) =>
        ServiceUserAssignment.create({
          id: uuidv7(),
          serviceId: data.serviceId,
          userId,
          businessId: data.businessId,
          createdBy: data.assignedBy,
        }),
      );
      const saveResult =
        await this.serviceUserAssignmentRepository.saveAll(assignments);
      if (!saveResult.ok) throw new Error(JSON.stringify(saveResult.error));
    }

    const toRemove = existingResult.value.filter(
      (a) => !incomingUserIds.has(a.userId),
    );
    for (const assignment of toRemove) {
      const deleteResult =
        await this.serviceUserAssignmentRepository.deleteById(assignment.id);
      if (!deleteResult.ok) throw new Error(JSON.stringify(deleteResult.error));
    }
  }

  // (single) class --> sync --> class groups (multiple)
  private async syncClassClassGroups(
    data: SyncClassClassGroupsEvent,
  ): Promise<void> {
    const target = await this.classRepository.findById(data.classId);
    if (!target.ok) throw new Error(JSON.stringify(target.error));
    if (!target.value) return;
    if (!this.isCurrent(target.value.updatedAt, data.updatedAt)) return;

    const existingResult =
      await this.classGroupAssignmentRepository.findAllByClass(data.classId);
    if (!existingResult.ok)
      throw new Error(JSON.stringify(existingResult.error));

    const existingGroupIds = new Set(
      existingResult.value.map((a) => a.classGroupId),
    );
    const incomingGroupIds = new Set(data.classGroupIds);
    const newGroupIds = data.classGroupIds.filter(
      (id) => !existingGroupIds.has(id),
    );

    if (newGroupIds.length > 0) {
      const assignments = newGroupIds.map((classGroupId) =>
        ClassGroupAssignment.create({
          id: uuidv7(),
          classId: data.classId,
          classGroupId,
          businessId: data.businessId,
          createdBy: data.assignedBy,
        }),
      );
      const saveResult =
        await this.classGroupAssignmentRepository.saveAll(assignments);
      if (!saveResult.ok) throw new Error(JSON.stringify(saveResult.error));
    }

    const toRemove = existingResult.value.filter(
      (a) => !incomingGroupIds.has(a.classGroupId) && !a.isDeleted,
    );
    for (const assignment of toRemove) {
      const deleteResult = await this.classGroupAssignmentRepository.deleteById(
        assignment.id,
      );
      if (!deleteResult.ok) throw new Error(JSON.stringify(deleteResult.error));
    }
  }

  // (single) class group --> sync --> classes (multiple)
  private async syncClassGroupClasses(
    data: SyncClassGroupClassesEvent,
  ): Promise<void> {
    const target = await this.classGroupRepository.findById(data.classGroupId);
    if (!target.ok) throw new Error(JSON.stringify(target.error));
    if (!target.value) return;
    if (!this.isCurrent(target.value.updatedAt, data.updatedAt)) return;

    const existingResult =
      await this.classGroupAssignmentRepository.findAllByClassGroup(
        data.classGroupId,
      );
    if (!existingResult.ok)
      throw new Error(JSON.stringify(existingResult.error));

    const existingClassIds = new Set(
      existingResult.value.map((a) => a.classId),
    );
    const incomingClassIds = new Set(data.classIds);
    const newClassIds = data.classIds.filter((id) => !existingClassIds.has(id));

    if (newClassIds.length > 0) {
      const assignments = newClassIds.map((classId) =>
        ClassGroupAssignment.create({
          id: uuidv7(),
          classId,
          classGroupId: data.classGroupId,
          businessId: data.businessId,
          createdBy: data.assignedBy,
        }),
      );
      const saveResult =
        await this.classGroupAssignmentRepository.saveAll(assignments);
      if (!saveResult.ok) throw new Error(JSON.stringify(saveResult.error));
    }

    const toRemove = existingResult.value.filter(
      (a) => !incomingClassIds.has(a.classId) && !a.isDeleted,
    );
    for (const assignment of toRemove) {
      const deleteResult = await this.classGroupAssignmentRepository.deleteById(
        assignment.id,
      );
      if (!deleteResult.ok) throw new Error(JSON.stringify(deleteResult.error));
    }
  }
}

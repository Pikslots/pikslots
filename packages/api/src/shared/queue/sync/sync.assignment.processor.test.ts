import { Job } from 'bullmq';

jest.mock('uuid', () => {
  let n = 0;
  return { v7: () => `mock-generated-id-${++n}` };
});
import { ok } from '@pikslots/domain';
import type {
  ClassGroupAssignmentRepository,
  ClassGroupRepository,
  ClassRepository,
  ServiceGroupAssignmentRepository,
  ServiceGroupRepository,
  ServiceRepository,
  ServiceUserAssignmentRepository,
} from '@pikslots/domain';
import { PIKSLOT_EVENTS } from '../jobs/pikslot.events';
import { SyncAssignmentProcessor } from './sync.assignment.processor';

type AssignmentRow = {
  id: string;
  isDeleted?: boolean;
  serviceId?: string;
  serviceGroupId?: string;
  userId?: string;
  classId?: string;
  classGroupId?: string;
};

const BUSINESS = 'business-1';
const ASSIGNED_BY = 'user-admin-1';

function memoryAssignmentRepo() {
  const rows: AssignmentRow[] = [];
  const filterBy = (field: keyof AssignmentRow, value: string) =>
    rows.filter((r) => !r.isDeleted && r[field] === value);
  const saveAll = jest.fn((items: AssignmentRow[]) => {
    rows.push(...items);
    return Promise.resolve(ok(undefined));
  });
  const deleteById = jest.fn((id: string) => {
    const idx = rows.findIndex((r) => r.id === id);
    if (idx >= 0) rows.splice(idx, 1);
    return Promise.resolve(ok(undefined));
  });
  return {
    rows,
    findAllByService: jest.fn((id: string) =>
      Promise.resolve(ok(filterBy('serviceId', id))),
    ),
    findAllByServiceGroup: jest.fn((id: string) =>
      Promise.resolve(ok(filterBy('serviceGroupId', id))),
    ),
    findAllByClassGroup: jest.fn((id: string) =>
      Promise.resolve(ok(filterBy('classGroupId', id))),
    ),
    findAllByClass: jest.fn((id: string) =>
      Promise.resolve(ok(filterBy('classId', id))),
    ),
    saveAll,
    deleteById,
  };
}

function targetRepo(updatedAt: string) {
  return {
    findById: jest.fn(() =>
      Promise.resolve(ok({ updatedAt: new Date(updatedAt) })),
    ),
  };
}

function fakeJob(name: string, data: Record<string, unknown>) {
  return { name, data } as unknown as Job<unknown, void, string>;
}

function buildProcessor() {
  const serviceGroupAssignments = memoryAssignmentRepo();
  const serviceUserAssignments = memoryAssignmentRepo();
  const classGroupAssignments = memoryAssignmentRepo();
  const serviceRepo = targetRepo('2026-12-31T12:00:00.000Z');
  const serviceGroupRepo = targetRepo('2026-12-31T12:00:00.000Z');
  const classRepo = targetRepo('2026-12-31T12:00:00.000Z');
  const classGroupRepo = targetRepo('2026-12-31T12:00:00.000Z');
  const processor = new SyncAssignmentProcessor(
    serviceGroupAssignments as unknown as ServiceGroupAssignmentRepository,
    serviceUserAssignments as unknown as ServiceUserAssignmentRepository,
    classGroupAssignments as unknown as ClassGroupAssignmentRepository,
    serviceRepo as unknown as ServiceRepository,
    serviceGroupRepo as unknown as ServiceGroupRepository,
    classRepo as unknown as ClassRepository,
    classGroupRepo as unknown as ClassGroupRepository,
  );
  return {
    processor,
    serviceGroupAssignments,
    serviceUserAssignments,
    classGroupAssignments,
    serviceRepo,
    serviceGroupRepo,
    classRepo,
    classGroupRepo,
  };
}

describe('SyncAssignmentProcessor', () => {
  it('dispatches all five job names on the merged queue', async () => {
    const {
      processor,
      serviceGroupAssignments,
      serviceUserAssignments,
      classGroupAssignments,
    } = buildProcessor();

    await processor.process(
      fakeJob(
        PIKSLOT_EVENTS.SERVICE_GROUP_ASSIGNMENT.SYNC_SERVICE_SERVICE_GROUPS,
        {
          serviceId: 'svc-1',
          serviceGroupIds: ['sg-1'],
          businessId: BUSINESS,
          assignedBy: ASSIGNED_BY,
          updatedAt: '2026-12-31T12:00:00.000Z',
        },
      ),
    );
    await processor.process(
      fakeJob(
        PIKSLOT_EVENTS.SERVICE_GROUP_ASSIGNMENT.SYNC_SERVICE_GROUP_SERVICES,
        {
          serviceGroupId: 'sg-2',
          serviceIds: ['svc-2'],
          businessId: BUSINESS,
          assignedBy: ASSIGNED_BY,
          updatedAt: '2026-12-31T12:00:00.000Z',
        },
      ),
    );
    await processor.process(
      fakeJob(PIKSLOT_EVENTS.SERVICE_USER_ASSIGNMENT.SYNC_SERVICE_TO_USERS, {
        serviceId: 'svc-3',
        userIds: ['user-1'],
        businessId: BUSINESS,
        assignedBy: ASSIGNED_BY,
        updatedAt: '2026-12-31T12:00:00.000Z',
      }),
    );
    await processor.process(
      fakeJob(PIKSLOT_EVENTS.CLASS_GROUP_ASSIGNMENT.SYNC_CLASS_CLASS_GROUPS, {
        classId: 'class-1',
        classGroupIds: ['cg-1'],
        businessId: BUSINESS,
        assignedBy: ASSIGNED_BY,
        updatedAt: '2026-12-31T12:00:00.000Z',
      }),
    );
    await processor.process(
      fakeJob(PIKSLOT_EVENTS.CLASS_GROUP_ASSIGNMENT.SYNC_CLASS_GROUP_CLASSES, {
        classGroupId: 'cg-2',
        classIds: ['class-2'],
        businessId: BUSINESS,
        assignedBy: ASSIGNED_BY,
        updatedAt: '2026-12-31T12:00:00.000Z',
      }),
    );

    expect(serviceGroupAssignments.rows).toHaveLength(2);
    expect(serviceUserAssignments.rows).toHaveLength(1);
    expect(classGroupAssignments.rows).toHaveLength(2);
  });

  it('running the same sync twice leaves the same assignments', async () => {
    const { processor, serviceGroupAssignments, serviceUserAssignments } =
      buildProcessor();
    const job = fakeJob(
      PIKSLOT_EVENTS.SERVICE_GROUP_ASSIGNMENT.SYNC_SERVICE_SERVICE_GROUPS,
      {
        serviceId: 'svc-1',
        serviceGroupIds: ['sg-1', 'sg-2'],
        businessId: BUSINESS,
        assignedBy: ASSIGNED_BY,
        updatedAt: '2026-12-31T12:00:00.000Z',
      },
    );

    await processor.process(job);
    await processor.process(job);

    expect(serviceGroupAssignments.rows).toHaveLength(2);
    expect(
      serviceGroupAssignments.rows.map((a) => a.serviceGroupId ?? '').sort(),
    ).toEqual(['sg-1', 'sg-2']);
    expect(serviceGroupAssignments.saveAll).toHaveBeenCalledTimes(1);

    const userJob = fakeJob(
      PIKSLOT_EVENTS.SERVICE_USER_ASSIGNMENT.SYNC_SERVICE_TO_USERS,
      {
        serviceId: 'svc-1',
        userIds: ['user-1', 'user-2'],
        businessId: BUSINESS,
        assignedBy: ASSIGNED_BY,
        updatedAt: '2026-12-31T12:00:00.000Z',
      },
    );
    await processor.process(userJob);
    await processor.process(userJob);
    expect(serviceUserAssignments.rows).toHaveLength(2);
  });

  it('an old job retried after a newer one does not overwrite the newer edit', async () => {
    const { processor, serviceGroupAssignments, serviceRepo } =
      buildProcessor();
    const oldJob = fakeJob(
      PIKSLOT_EVENTS.SERVICE_GROUP_ASSIGNMENT.SYNC_SERVICE_SERVICE_GROUPS,
      {
        serviceId: 'svc-1',
        serviceGroupIds: ['sg-1', 'sg-2'],
        businessId: BUSINESS,
        assignedBy: ASSIGNED_BY,
        updatedAt: '2026-12-31T12:00:00.000Z',
      },
    );
    await processor.process(oldJob);
    expect(serviceGroupAssignments.rows).toHaveLength(2);

    // Newer edit removes sg-2 and updates the service row.
    serviceRepo.findById.mockResolvedValue(
      ok({ updatedAt: new Date('2026-12-31T12:01:00.000Z') }),
    );
    const newerJob = fakeJob(
      PIKSLOT_EVENTS.SERVICE_GROUP_ASSIGNMENT.SYNC_SERVICE_SERVICE_GROUPS,
      {
        serviceId: 'svc-1',
        serviceGroupIds: ['sg-1'],
        businessId: BUSINESS,
        assignedBy: ASSIGNED_BY,
        updatedAt: '2026-12-31T12:01:00.000Z',
      },
    );
    await processor.process(newerJob);
    expect(
      serviceGroupAssignments.rows.map((a) => a.serviceGroupId ?? ''),
    ).toEqual(['sg-1']);

    // The old job is retried after the newer edit landed. It must be ignored.
    await processor.process(oldJob);
    expect(
      serviceGroupAssignments.rows.map((a) => a.serviceGroupId ?? ''),
    ).toEqual(['sg-1']);
  });

  it('applies a legacy job that has no updatedAt field', async () => {
    const { processor, serviceUserAssignments } = buildProcessor();
    await processor.process(
      fakeJob(PIKSLOT_EVENTS.SERVICE_USER_ASSIGNMENT.SYNC_SERVICE_TO_USERS, {
        serviceId: 'svc-1',
        userIds: ['user-legacy'],
        businessId: BUSINESS,
        assignedBy: ASSIGNED_BY,
      }),
    );
    expect(serviceUserAssignments.rows).toHaveLength(1);
  });
});

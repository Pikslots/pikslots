import { migrateLegacySyncQueues } from './legacy.sync.queue.migrator';

describe('migrateLegacySyncQueues', () => {
  it('moves waiting and delayed jobs into the merged queue and removes them from the old queue', async () => {
    const removeFirst = jest.fn().mockResolvedValue(undefined);
    const removeSecond = jest.fn().mockResolvedValue(undefined);
    const oldQueue = {
      name: 'sync.service.service.groups',
      getJobs: jest.fn().mockResolvedValue([
        {
          id: '1',
          name: 'sync.service.service.groups',
          data: { serviceId: 'svc-1' },
          remove: removeFirst,
        },
        {
          id: '2',
          name: 'sync.service.to.users',
          data: { serviceId: 'svc-2' },
          remove: removeSecond,
        },
      ]),
    };
    const targetQueue = { add: jest.fn().mockResolvedValue(undefined) };

    const moved = await migrateLegacySyncQueues([oldQueue], targetQueue);

    expect(moved).toBe(2);
    expect(oldQueue.getJobs).toHaveBeenCalledWith(
      ['waiting', 'delayed', 'paused', 'prioritized'],
      0,
      -1,
      true,
    );
    expect(targetQueue.add).toHaveBeenNthCalledWith(
      1,
      'sync.service.service.groups',
      { serviceId: 'svc-1' },
      { jobId: 'sync.service.service.groups-1' },
    );
    expect(targetQueue.add).toHaveBeenNthCalledWith(
      2,
      'sync.service.to.users',
      { serviceId: 'svc-2' },
      { jobId: 'sync.service.service.groups-2' },
    );
    expect(removeFirst).toHaveBeenCalled();
    expect(removeSecond).toHaveBeenCalled();
  });

  it('does not fail when a job was already taken before remove', async () => {
    const oldQueue = {
      name: 'sync.class.class.groups',
      getJobs: jest.fn().mockResolvedValue([
        {
          id: '3',
          name: 'sync.class.class.groups',
          data: { classId: 'class-1' },
          remove: jest.fn().mockRejectedValue(new Error('locked')),
        },
      ]),
    };
    const targetQueue = { add: jest.fn().mockResolvedValue(undefined) };

    await expect(
      migrateLegacySyncQueues([oldQueue], targetQueue),
    ).resolves.toBe(1);
  });
});

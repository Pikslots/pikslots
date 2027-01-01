import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { ConfigService } from '@nestjs/config';
import { OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { Queue } from 'bullmq';
import { Env } from '../../config/env';
import {
  LEGACY_SYNC_QUEUE_NAMES,
  SYNC_ASSIGNMENTS_QUEUE,
} from '../jobs/pikslot.events';

type LegacySource = {
  name: string;
  getJobs: Queue['getJobs'];
};

type MigrationTarget = Pick<Queue, 'add'>;

/**
 * Moves jobs left in the five old sync.* queues into the merged
 * sync.assignments queue. Jobs are added before they are removed, so a crash
 * half way through only causes an idempotent re-run, never a lost job.
 */
export async function migrateLegacySyncQueues(
  sources: LegacySource[],
  target: MigrationTarget,
): Promise<number> {
  let moved = 0;
  for (const source of sources) {
    const jobs = await source.getJobs(
      ['waiting', 'delayed', 'paused', 'prioritized'],
      0,
      -1,
      true,
    );
    for (const job of jobs) {
      if (!job?.name) continue;
      await target.add(job.name, job.data, {
        jobId: `${source.name}-${job.id}`,
      });
      try {
        await job.remove();
      } catch {
        // If another worker grabbed it, it is no longer waiting to migrate.
      }
      moved++;
    }
  }
  return moved;
}

@Injectable()
export class LegacySyncQueueMigrator
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(LegacySyncQueueMigrator.name);
  private legacyQueues: Queue[] = [];

  constructor(
    @InjectQueue(SYNC_ASSIGNMENTS_QUEUE)
    private readonly syncQueue: Queue,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    const connection = {
      host: this.config.get<string>('REDIS_HOST'),
      port: this.config.get<number>('REDIS_PORT'),
      password: this.config.get<string>('REDIS_PASSWORD'),
      db: this.config.get<number>('REDIS_DB'),
    };
    this.legacyQueues = LEGACY_SYNC_QUEUE_NAMES.map(
      (name) => new Queue(name, { connection }),
    );
    try {
      const moved = await migrateLegacySyncQueues(
        this.legacyQueues.map((queue) => ({
          name: queue.name,
          getJobs: queue.getJobs.bind(queue) as LegacySource['getJobs'],
        })),
        this.syncQueue,
      );
      if (moved > 0) {
        this.logger.log(
          `Moved ${moved} job(s) from legacy sync queues to ${SYNC_ASSIGNMENTS_QUEUE}`,
        );
      }
    } catch (error) {
      this.logger.warn(
        `Could not migrate legacy sync queues: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    } finally {
      await this.closeLegacyQueues();
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.closeLegacyQueues();
  }

  private async closeLegacyQueues(): Promise<void> {
    const queues = this.legacyQueues;
    this.legacyQueues = [];
    await Promise.all(
      queues.map((queue) => queue.close().catch(() => undefined)),
    );
  }
}

import {
  Global,
  Inject,
  Logger,
  Module,
  OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Kysely, PostgresDialect, sql } from 'kysely';
import { Pool } from 'pg';
import { Env } from '../config/env';
import { PikSlotsDatabase } from './schema';
import { runMigrations } from './migration.runner';

export const PIKSLOTS_DB = 'PIKSLOTS_DB';
export type PikSlotsPersistence = Kysely<PikSlotsDatabase>;

const KyselyProvider = {
  provide: PIKSLOTS_DB,
  inject: [ConfigService],
  useFactory: async (
    configService: ConfigService<Env, true>,
  ): Promise<PikSlotsPersistence> => {
    const logger = new Logger('Pikslots Database Module');
    const dialect = new PostgresDialect({
      pool: new Pool({
        connectionString: configService.get('DATABASE_URL', { infer: true }),
        max: 10,
      }).on('error', (error) => {
        logger.log('Database error : ' + error.message);
      }),
    });
    const db = new Kysely<PikSlotsDatabase>({ dialect });
    await sql`SELECT 1`.execute(db);
    await runMigrations(db);
    return db;
  },
};

@Global()
@Module({
  providers: [KyselyProvider],
  exports: [PIKSLOTS_DB],
})
export class PikslotsDatabaseModule implements OnApplicationShutdown {
  constructor(@Inject(PIKSLOTS_DB) private readonly db: PikSlotsPersistence) {}

  /** The pool is a plain factory value with no lifecycle hook of its own.
   * Closed on application shutdown, not module destroy, because BullMQ's
   * workers wait for their current job in their own onApplicationShutdown
   * and that job may still need the database. */
  async onApplicationShutdown(): Promise<void> {
    await this.db.destroy();
  }
}

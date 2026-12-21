import { parentPort, workerData, type MessagePort } from 'node:worker_threads';
import pg from 'pg';
import {
  studioSchema,
  filmSchema,
  desktopSchema,
  routineSchema,
  budgetSchema,
  precisionMigration,
  adBalanceMigration,
  rewardsSchema,
  impressionSchema,
  postgresSchema,
  waitlistAliasesMigration,
} from './postgres-schema.js';

const { connectionString, port } = workerData as { connectionString: string; port: MessagePort };
const client = new pg.Client({
  connectionString,
  application_name: 'runly',
  connectionTimeoutMillis: 8000,
  statement_timeout: 12000,
  types: {
    getTypeParser(oid, format) {
      if (oid === pg.types.builtins.INT8)
        return (value: string) => {
          const number = Number(value);
          if (!Number.isSafeInteger(number)) throw new Error('Database integer exceeds safe range');
          return number;
        };
      if (oid === pg.types.builtins.NUMERIC) return Number;
      return pg.types.getTypeParser(oid, format);
    },
  },
});
client.on('error', () => parentPort?.postMessage('connection-lost'));

async function open() {
  await client.connect();
  const lock = await client.query<{ locked: boolean }>(
    'SELECT pg_try_advisory_lock(486602119, 1) AS locked',
  );
  if (!lock.rows[0]?.locked) throw new Error('Another Runly instance owns this database');
  await client.query('BEGIN');
  try {
    const schema = await client.query<{ present: boolean }>(
      "SELECT to_regnamespace('runly_app') IS NOT NULL AS present",
    );
    if (!schema.rows[0]?.present) await client.query(postgresSchema);
    const versions = await client.query<{ version: number }>(
      'SELECT version FROM runly_app.schema_version ORDER BY version',
    );
    const version = versions.rows[0]?.version;
    if (
      versions.rows.length !== 1 ||
      (version !== 1 &&
        version !== 2 &&
        version !== 3 &&
        version !== 4 &&
        version !== 5 &&
        version !== 6 &&
        version !== 7 &&
        version !== 8 &&
        version !== 9 && version !== 10 && version !== 11 && version !== 12 && version !== 13)
    )
      throw new Error('Unsupported Runly PostgreSQL schema version');
    if (version === 1) await client.query(waitlistAliasesMigration);
    if (version < 3)
      await client.query(
        'ALTER TABLE runly_app.waitlist ADD COLUMN approved_at BIGINT; UPDATE runly_app.schema_version SET version=3 WHERE version=2',
      );
    if (version < 4)
      await client.query(
        'CREATE TABLE runly_app.publications(chat_id TEXT PRIMARY KEY REFERENCES runly_app.chats(id) ON DELETE CASCADE,id TEXT NOT NULL UNIQUE,path TEXT NOT NULL,content TEXT NOT NULL,published_at BIGINT NOT NULL,views BIGINT NOT NULL); UPDATE runly_app.schema_version SET version=4 WHERE version=3',
      );
    if (version < 5)
      await client.query(
        'ALTER TABLE runly_app.users ADD COLUMN profile_avatar TEXT; UPDATE runly_app.schema_version SET version=5 WHERE version=4',
      );
    if (version < 6)
      await client.query(
        'SET LOCAL search_path TO runly_app;' +
          budgetSchema +
          'UPDATE schema_version SET version=6 WHERE version=5',
      );
    if (version < 7)
      await client.query(
        'SET LOCAL search_path TO runly_app;' +
          studioSchema +
          'UPDATE schema_version SET version=7 WHERE version=6',
      );
    if (version < 8)
      await client.query(
        'SET LOCAL search_path TO runly_app;' +
          filmSchema +
          'UPDATE schema_version SET version=8 WHERE version=7',
      );
    if (version < 9)
      await client.query(
        'SET LOCAL search_path TO runly_app;' +
          routineSchema +
          'UPDATE schema_version SET version=9 WHERE version=8',
      );
    if (version < 10)
      await client.query('SET LOCAL search_path TO runly_app;' + desktopSchema +
        'UPDATE schema_version SET version=10 WHERE version=9');
    if(version < 11) await client.query('SET LOCAL search_path TO runly_app;' + precisionMigration + rewardsSchema);
    if(version < 12) await client.query('SET LOCAL search_path TO runly_app;'+adBalanceMigration);
    if (version < 13)
      await client.query('SET LOCAL search_path TO runly_app;' + impressionSchema +
        'UPDATE schema_version SET version=13 WHERE version=12');
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  }
  await client.query('SET search_path TO runly_app');
}

type Request = {
  action: 'open' | 'query' | 'close';
  sql?: string;
  args?: unknown[];
  ready: Int32Array;
};

port.on('message', async ({ action, sql, args, ready }: Request) => {
  try {
    if (action === 'open') await open();
    if (action === 'close') await client.end();
    const queried = action === 'query' ? await client.query(sql!, args) : undefined;
    const result = Array.isArray(queried) ? queried.at(-1) : queried;
    const rows = result?.rows ?? [];
    for (const row of rows) delete row._runly_order;
    port.postMessage({ result: { rows, changes: result?.rowCount ?? 0 } });
  } catch (error) {
    port.postMessage({
      error: error instanceof Error ? error.message : 'PostgreSQL operation failed',
    });
  } finally {
    Atomics.store(ready, 0, 1);
    Atomics.notify(ready, 0);
  }
});

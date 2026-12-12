import { randomUUID } from 'node:crypto';
import { PostgresDatabase } from './postgres.js';
import { openSqlite } from './sqlite.js';

const postgresUrl = process.env.DATABASE_URL?.trim();
export const db = postgresUrl ? new PostgresDatabase(postgresUrl) : openSqlite();
export const databaseSql = {
  substringPosition: postgresUrl ? 'strpos' : 'instr',
  greatest: postgresUrl ? 'greatest' : 'max',
  utcDay: postgresUrl
    ? "to_char(to_timestamp(created_at/1000.0) AT TIME ZONE 'UTC','YYYY-MM-DD')"
    : "strftime('%Y-%m-%d',created_at/1000,'unixepoch')",
};

export const one = <T = any>(sql: string, ...args: any[]): T | undefined =>
  db.prepare(sql).get(...args) as T | undefined;
export const all = <T = any>(sql: string, ...args: any[]): T[] =>
  db.prepare(sql).all(...args) as T[];
export const run = (sql: string, ...args: any[]) => db.prepare(sql).run(...args);
export function transaction<T>(fn: () => T): T {
  db.exec(postgresUrl ? 'BEGIN' : 'BEGIN IMMEDIATE');
  try {
    const value = fn();
    db.exec('COMMIT');
    return value;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
export const id = () => randomUUID();
export function event(jobId: string, type: string, payload: unknown) {
  run(
    'INSERT INTO events(job_id,type,payload,created_at) VALUES(?,?,?,?)',
    jobId,
    type,
    JSON.stringify(payload),
    Date.now(),
  );
}
export function audit(userId: string, action: string, resource: string) {
  run('INSERT INTO audit VALUES(?,?,?,?,?)', id(), userId, action, resource, Date.now());
}
export function safePath(path: string) {
  if (
    !path ||
    path.length > 200 ||
    path.startsWith('/') ||
    path.includes('\\') ||
    path.split('/').some((p) => p === '..' || p === '.' || !p) ||
    /[:\x00-\x1f]/.test(path) ||
    path.startsWith('.git/') ||
    path === '.env' ||
    path.startsWith('.env.')
  )
    throw Object.assign(
      new Error('Use a relative project path without parent directories or secrets'),
      { status: 400 },
    );
  return path;
}

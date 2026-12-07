import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
const file = process.env.DATABASE_PATH || './data/runly.db';
if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
export const db = new DatabaseSync(file);
db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT UNIQUE NOT NULL,name TEXT NOT NULL,password TEXT,role TEXT DEFAULT 'member',credits INTEGER DEFAULT 0,plan TEXT DEFAULT 'free',stripe_customer TEXT,created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id TEXT REFERENCES users(id) ON DELETE CASCADE,expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY,owner_id TEXT REFERENCES users(id),name TEXT NOT NULL,kind TEXT NOT NULL,description TEXT DEFAULT '',archived INTEGER DEFAULT 0,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS members(project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,user_id TEXT REFERENCES users(id),role TEXT NOT NULL,PRIMARY KEY(project_id,user_id));
CREATE TABLE IF NOT EXISTS files(project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,path TEXT,content TEXT NOT NULL,updated_at INTEGER NOT NULL,PRIMARY KEY(project_id,path));
CREATE TABLE IF NOT EXISTS messages(id TEXT PRIMARY KEY,project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,role TEXT,content TEXT,created_at INTEGER);
CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY,project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,user_id TEXT REFERENCES users(id),kind TEXT,status TEXT,prompt TEXT,config TEXT,provider_id TEXT,provider_task TEXT,result TEXT,error TEXT,reserved INTEGER DEFAULT 0,attempts INTEGER DEFAULT 0,created_at INTEGER,updated_at INTEGER);
CREATE UNIQUE INDEX IF NOT EXISTS active_project_job ON jobs(project_id) WHERE status IN ('queued','running','waiting');
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY AUTOINCREMENT,job_id TEXT REFERENCES jobs(id) ON DELETE CASCADE,type TEXT,payload TEXT,created_at INTEGER);
CREATE TABLE IF NOT EXISTS usage(id TEXT PRIMARY KEY,user_id TEXT REFERENCES users(id),job_id TEXT,provider TEXT,model TEXT,input_tokens INTEGER DEFAULT 0,output_tokens INTEGER DEFAULT 0,credits INTEGER,cost_usd REAL,cost_basis TEXT,created_at INTEGER);
CREATE TABLE IF NOT EXISTS ledger(id TEXT PRIMARY KEY,user_id TEXT,amount INTEGER,reason TEXT,reference TEXT UNIQUE,created_at INTEGER);
CREATE TABLE IF NOT EXISTS webhook_events(id TEXT PRIMARY KEY,created_at INTEGER);
CREATE TABLE IF NOT EXISTS audit(id TEXT PRIMARY KEY,user_id TEXT,action TEXT,resource TEXT,created_at INTEGER);
CREATE TABLE IF NOT EXISTS project_intents(user_id TEXT REFERENCES users(id),request_id TEXT,project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,job_id TEXT,run_error TEXT,PRIMARY KEY(user_id,request_id));
CREATE INDEX IF NOT EXISTS jobs_queue ON jobs(status,created_at);
CREATE INDEX IF NOT EXISTS messages_project ON messages(project_id,created_at);`);
export const one = <T = any>(sql: string, ...args: any[]): T | undefined =>
  db.prepare(sql).get(...args) as T | undefined;
export const all = <T = any>(sql: string, ...args: any[]): T[] =>
  db.prepare(sql).all(...args) as T[];
export const run = (sql: string, ...args: any[]) => db.prepare(sql).run(...args);
export function transaction<T>(fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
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

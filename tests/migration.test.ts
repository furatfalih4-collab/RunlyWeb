import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
const folder = await mkdtemp(join(tmpdir(), 'runly-migration-'));
process.env.DATABASE_PATH = join(folder, 'legacy.db');
const legacy = new DatabaseSync(process.env.DATABASE_PATH);
legacy.exec(
  `create table users(id text primary key,email text unique not null,name text not null,password text,role text default 'member',credits integer default 0,plan text default 'free',stripe_customer text,created_at integer not null);create table projects(id text primary key,owner_id text,name text not null,kind text not null,description text default '',archived integer default 0,created_at integer not null,updated_at integer not null);create table messages(id text primary key,project_id text,role text,content text,created_at integer);insert into users(id,email,name,created_at) values('legacy-user','legacy@example.test','Existing owner',1);insert into projects(id,owner_id,name,kind,created_at,updated_at) values('legacy-project','legacy-user','Existing project','app',1,2);insert into messages values('legacy-message','legacy-project','assistant','Existing conversation stays intact',2);`,
);
legacy.exec(
  "INSERT INTO projects(id,owner_id,name,kind,created_at,updated_at) VALUES('legacy-empty','legacy-user','Empty folder','app',1,2)",
);
legacy.close();
const { one, db } = await import('../server/db.js');
after(async () => {
  db.close();
  await rm(folder, { recursive: true, force: true });
});
test('additive migration preserves existing users, projects and conversation history', () => {
  const c = one('SELECT * FROM chats WHERE project_id=?', 'legacy-project')!;
  assert.ok(c.id);
  assert.equal(c.name, 'Existing project');
  assert.equal(one('SELECT chat_id FROM messages WHERE id=?', 'legacy-message')!.chat_id, c.id);
  assert.equal(
    one('SELECT content FROM messages WHERE id=?', 'legacy-message')!.content,
    'Existing conversation stays intact',
  );
  assert.equal(one('SELECT COUNT(*) n FROM users')!.n, 1);
  assert.equal(c.draft, '');
  assert.equal(one('SELECT * FROM chats WHERE project_id=?', 'legacy-empty'), undefined);
  assert.equal(
    one('SELECT is_workspace FROM projects WHERE id=?', 'legacy-project')!.is_workspace,
    0,
  );
});

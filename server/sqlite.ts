import { desktopSchema, routineSchema, filmSchema, studioSchema, budgetSchema, impressionSchema, rewardsSchema } from './postgres-schema.js';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
export function openSqlite() {
  const file = process.env.DATABASE_PATH || './data/runly.db';
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
  CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT UNIQUE NOT NULL,name TEXT NOT NULL,password TEXT,role TEXT DEFAULT 'member',credits INTEGER DEFAULT 0,plan TEXT DEFAULT 'free',stripe_customer TEXT,created_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS policy_acceptances(
   user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
   version TEXT NOT NULL, accepted_at INTEGER NOT NULL, method TEXT NOT NULL, PRIMARY KEY(user_id,version)
  );
  CREATE TABLE IF NOT EXISTS member_requests(
   id INTEGER PRIMARY KEY AUTOINCREMENT,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
   category TEXT NOT NULL,message TEXT NOT NULL,created_at INTEGER NOT NULL,resolved_at INTEGER);
  CREATE TABLE IF NOT EXISTS waitlist(
    position INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    joined_at INTEGER NOT NULL,
    visible INTEGER NOT NULL DEFAULT 0,
    admitted_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS waitlist_aliases(
    position INTEGER PRIMARY KEY REFERENCES waitlist(position) ON DELETE CASCADE,
    name TEXT NOT NULL UNIQUE
  );
  CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id TEXT REFERENCES users(id) ON DELETE CASCADE,expires_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY,owner_id TEXT REFERENCES users(id),name TEXT NOT NULL,kind TEXT NOT NULL,description TEXT DEFAULT '',archived INTEGER DEFAULT 0,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS members(project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,user_id TEXT REFERENCES users(id),role TEXT NOT NULL,PRIMARY KEY(project_id,user_id));
  CREATE TABLE IF NOT EXISTS files(project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,path TEXT,content TEXT NOT NULL,updated_at INTEGER NOT NULL,PRIMARY KEY(project_id,path));
  CREATE TABLE IF NOT EXISTS messages(id TEXT PRIMARY KEY,project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,role TEXT,content TEXT,created_at INTEGER);
  CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY,project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,user_id TEXT REFERENCES users(id),kind TEXT,status TEXT,prompt TEXT,config TEXT,provider_id TEXT,provider_task TEXT,result TEXT,error TEXT,reserved INTEGER DEFAULT 0,attempts INTEGER DEFAULT 0,created_at INTEGER,updated_at INTEGER);
  CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY AUTOINCREMENT,job_id TEXT REFERENCES jobs(id) ON DELETE CASCADE,type TEXT,payload TEXT,created_at INTEGER);
  CREATE TABLE IF NOT EXISTS usage(id TEXT PRIMARY KEY,user_id TEXT REFERENCES users(id),job_id TEXT,provider TEXT,model TEXT,input_tokens INTEGER DEFAULT 0,output_tokens INTEGER DEFAULT 0,credits INTEGER,cost_usd REAL,cost_basis TEXT,created_at INTEGER);
  CREATE TABLE IF NOT EXISTS ledger(id TEXT PRIMARY KEY,user_id TEXT,amount INTEGER,reason TEXT,reference TEXT UNIQUE,created_at INTEGER);
  CREATE TABLE IF NOT EXISTS webhook_events(id TEXT PRIMARY KEY,created_at INTEGER);
  CREATE TABLE IF NOT EXISTS audit(id TEXT PRIMARY KEY,user_id TEXT,action TEXT,resource TEXT,created_at INTEGER);
  CREATE TABLE IF NOT EXISTS project_intents(user_id TEXT REFERENCES users(id),request_id TEXT,project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,job_id TEXT,run_error TEXT,PRIMARY KEY(user_id,request_id));
  CREATE INDEX IF NOT EXISTS jobs_queue ON jobs(status,created_at);
  CREATE INDEX IF NOT EXISTS messages_project ON messages(project_id,created_at);`);
  db.exec(budgetSchema);
  db.exec(studioSchema);
  db.exec(filmSchema);
  db.exec(routineSchema);
  db.exec(desktopSchema);
  // Additive, idempotent migrations preserve every existing project, message, and run.
  function column(table: string, name: string, definition: string) {
    if (!(db.prepare(`PRAGMA table_info(${table})`).all() as any[]).some((c) => c.name === name))
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${definition}`);
  }
  column('budget_wallets','ad_remaining','INTEGER NOT NULL DEFAULT 0');
  column('budget_runs','ad_held','INTEGER NOT NULL DEFAULT 0');
  column('usage','cost_nanos','INTEGER');
  column('usage','cached_input_tokens','INTEGER NOT NULL DEFAULT 0');
  column('usage','reasoning_tokens','INTEGER NOT NULL DEFAULT 0');
  column('usage','cache_write_30m','INTEGER NOT NULL DEFAULT 0');
  column('usage','cache_write_12h','INTEGER NOT NULL DEFAULT 0');
  column('usage','request_id','TEXT');
  column('budget_terms','allowance','INTEGER');
  db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS usage_request ON usage(job_id,provider,request_id) WHERE request_id IS NOT NULL;
     UPDATE usage SET cost_nanos=CAST(ROUND(cost_usd*1000000000) AS BIGINT) WHERE cost_nanos IS NULL AND cost_usd IS NOT NULL;
     UPDATE budget_terms SET allowance=CASE tier WHEN 'starter' THEN 25000000000 WHEN 'studio' THEN 50000000000 WHEN 'pro' THEN 85000000000 ELSE 0 END WHERE allowance IS NULL;`);
  db.exec(rewardsSchema);
  db.exec(impressionSchema);
  column('users', 'verified_admin', 'INTEGER NOT NULL DEFAULT 0');
  column('users', 'profile_avatar', 'TEXT');
  column('waitlist', 'approved_at', 'INTEGER');
  column('waitlist', 'avatar', "TEXT NOT NULL DEFAULT 'orbit'");
  column('projects', 'is_workspace', 'INTEGER NOT NULL DEFAULT 0');
  column('projects', 'icon', "TEXT NOT NULL DEFAULT 'folder'");
  column('projects', 'instructions', "TEXT NOT NULL DEFAULT ''");
  column('messages', 'chat_id', 'TEXT REFERENCES chats(id) ON DELETE CASCADE');
  column('jobs', 'chat_id', 'TEXT REFERENCES chats(id) ON DELETE CASCADE');
  column('jobs', 'request_id', 'TEXT');
  column('jobs', 'started_at', 'INTEGER');
  column('jobs', 'finished_at', 'INTEGER');
  column('project_intents', 'chat_id', 'TEXT');
  column('users', 'suspended', 'INTEGER NOT NULL DEFAULT 0');
  column('users', 'daily_limit', 'INTEGER');
  column('users', 'auth_subject', 'TEXT');
  column('users', 'telemetry_consent', 'INTEGER NOT NULL DEFAULT 0');
  db.exec(`
  CREATE UNIQUE INDEX IF NOT EXISTS users_auth_subject ON users(auth_subject) WHERE auth_subject IS NOT NULL;
  CREATE TABLE IF NOT EXISTS chats(id TEXT PRIMARY KEY,project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,owner_id TEXT NOT NULL REFERENCES users(id),name TEXT NOT NULL,archived INTEGER NOT NULL DEFAULT 0,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS platform_settings(name TEXT PRIMARY KEY,value TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS migrations(name TEXT PRIMARY KEY);CREATE TABLE IF NOT EXISTS chat_files(chat_id TEXT REFERENCES chats(id) ON DELETE CASCADE,path TEXT,content TEXT NOT NULL,updated_at INTEGER NOT NULL,PRIMARY KEY(chat_id,path));
  CREATE TABLE IF NOT EXISTS publications(chat_id TEXT PRIMARY KEY REFERENCES chats(id) ON DELETE CASCADE,id TEXT NOT NULL UNIQUE,path TEXT NOT NULL,content TEXT NOT NULL,published_at BIGINT NOT NULL,views BIGINT NOT NULL);
  CREATE INDEX IF NOT EXISTS chats_project ON chats(project_id,updated_at);
  CREATE TABLE IF NOT EXISTS project_knowledge(
   project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
   name TEXT NOT NULL,content TEXT NOT NULL,bytes INTEGER NOT NULL,updated_at INTEGER NOT NULL,
   PRIMARY KEY(project_id,name)
  );
  DROP INDEX IF EXISTS active_project_job;
  CREATE UNIQUE INDEX IF NOT EXISTS active_project_write ON jobs(project_id)
   WHERE kind<>'chat' AND status IN ('queued','running','waiting');
  CREATE UNIQUE INDEX IF NOT EXISTS active_chat_job ON jobs(chat_id)
   WHERE chat_id IS NOT NULL AND status IN ('queued','running','waiting');
  CREATE TABLE IF NOT EXISTS file_revisions(id TEXT PRIMARY KEY,project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,chat_id TEXT,job_id TEXT,path TEXT,previous_content TEXT,content TEXT,created_at INTEGER);
  CREATE TABLE IF NOT EXISTS plugin_preferences(user_id TEXT REFERENCES users(id),plugin_id TEXT,enabled INTEGER NOT NULL,PRIMARY KEY(user_id,plugin_id));
  CREATE TABLE IF NOT EXISTS oauth_states(state TEXT PRIMARY KEY,user_id TEXT REFERENCES users(id),provider TEXT,verifier TEXT,expires_at INTEGER);
  CREATE TABLE IF NOT EXISTS connections(id TEXT PRIMARY KEY,user_id TEXT REFERENCES users(id),provider TEXT,account_id TEXT,account_name TEXT,scopes TEXT,encrypted_tokens TEXT NOT NULL,expires_at INTEGER,status TEXT NOT NULL DEFAULT 'connected',created_at INTEGER,updated_at INTEGER,UNIQUE(user_id,provider,account_id));
  CREATE TABLE IF NOT EXISTS social_posts(id TEXT PRIMARY KEY,user_id TEXT REFERENCES users(id),connection_id TEXT REFERENCES connections(id) ON DELETE SET NULL,project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,content TEXT,media_url TEXT,status TEXT NOT NULL,scheduled_at INTEGER,published_at INTEGER,remote_id TEXT,error TEXT,created_at INTEGER,updated_at INTEGER);
  CREATE TABLE IF NOT EXISTS owner_access(session_token TEXT PRIMARY KEY REFERENCES sessions(token) ON DELETE CASCADE, key_version TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS auth_tokens(session_token TEXT PRIMARY KEY REFERENCES sessions(token) ON DELETE CASCADE,encrypted_tokens TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS product_events(id TEXT PRIMARY KEY,user_id TEXT,event TEXT,project_id TEXT,chat_id TEXT,job_id TEXT,request_id TEXT,properties TEXT,created_at INTEGER);
  CREATE UNIQUE INDEX IF NOT EXISTS first_onboarding_event ON product_events(user_id,event)
   WHERE event IN ('signup_completed','workspace_ready','activated');
  CREATE TABLE IF NOT EXISTS signup_intents(auth_subject TEXT PRIMARY KEY,welcome_opt_in INTEGER NOT NULL,created_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS welcome_events(
   user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
   status TEXT NOT NULL,attempts INTEGER NOT NULL DEFAULT 0,
   created_at INTEGER NOT NULL,next_attempt_at INTEGER NOT NULL,contact_synced_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS feedback(
   id TEXT PRIMARY KEY,author_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
   category TEXT NOT NULL CHECK(category IN ('bug','feature')),
   title TEXT NOT NULL,description TEXT NOT NULL,
   created_at INTEGER NOT NULL,hidden INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS feedback_by_author ON feedback(author_id,created_at);
  CREATE TABLE IF NOT EXISTS feedback_votes(
   feedback_id TEXT NOT NULL REFERENCES feedback(id) ON DELETE CASCADE,
   user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
   PRIMARY KEY(feedback_id,user_id)
  );
  CREATE TABLE IF NOT EXISTS operational_errors(id TEXT PRIMARY KEY,user_id TEXT,project_id TEXT,job_id TEXT,request_id TEXT,message TEXT,created_at INTEGER);
  CREATE TABLE IF NOT EXISTS revenue(id TEXT PRIMARY KEY,user_id TEXT,invoice_id TEXT UNIQUE,amount_minor INTEGER,currency TEXT,created_at INTEGER);
  CREATE TABLE IF NOT EXISTS infrastructure_usage(id TEXT PRIMARY KEY,user_id TEXT,project_id TEXT,job_id TEXT,kind TEXT,duration_ms INTEGER,cost_usd REAL,created_at INTEGER);
  CREATE TABLE IF NOT EXISTS alerts(id TEXT PRIMARY KEY,kind TEXT,resource TEXT,message TEXT,severity TEXT,acknowledged_at INTEGER,created_at INTEGER);
  CREATE UNIQUE INDEX IF NOT EXISTS open_alert ON alerts(kind,resource) WHERE acknowledged_at IS NULL;
  `);
  column('welcome_events', 'analytics_opt_in', 'INTEGER NOT NULL DEFAULT 0');
  column('jobs', 'analytics_opt_in', 'INTEGER NOT NULL DEFAULT 0');
  column('signup_intents', 'policy_version', 'TEXT');
  column('chats', 'draft', "TEXT NOT NULL DEFAULT ''");
  column('chats', 'kind', "TEXT NOT NULL DEFAULT 'chat'");
  column('chats', 'pinned', 'INTEGER NOT NULL DEFAULT 0');
  runMediaKinds();
  function runMediaKinds() {
    db.exec(
      "UPDATE chats SET kind=(SELECT kind FROM projects WHERE projects.id=chats.project_id) WHERE kind='chat' AND project_id IN(SELECT id FROM projects WHERE is_workspace=1 AND kind IN ('image','video'))",
    );
  }
  db.exec('BEGIN IMMEDIATE');
  try {
    for (const project of db
      .prepare(
        `SELECT * FROM projects p WHERE NOT EXISTS(SELECT 1 FROM chats WHERE project_id=p.id)
         AND (EXISTS(SELECT 1 FROM messages WHERE project_id=p.id)
           OR EXISTS(SELECT 1 FROM jobs WHERE project_id=p.id) OR (NOT EXISTS(SELECT 1 FROM migrations WHERE name='chat-files-v1') AND EXISTS(SELECT 1 FROM files WHERE project_id=p.id)))`,
      )
      .all() as any[]) {
      const chatId = randomUUID();
      db.prepare(
        'INSERT INTO chats(id,project_id,owner_id,name,archived,created_at,updated_at) VALUES(?,?,?,?,?,?,?)',
      ).run(
        chatId,
        project.id,
        project.owner_id,
        project.name,
        0,
        project.created_at,
        project.updated_at,
      );
      if (['image', 'video'].includes(project.kind))
        db.prepare('UPDATE chats SET kind=? WHERE id=?').run(project.kind, chatId);
      db.prepare('UPDATE messages SET chat_id=? WHERE project_id=? AND chat_id IS NULL').run(
        chatId,
        project.id,
      );
      db.prepare('UPDATE jobs SET chat_id=? WHERE project_id=? AND chat_id IS NULL').run(
        chatId,
        project.id,
      );
    }
    // Recover the originating conversation where revisions exist. Never copy outputs into sibling chats.
    db.exec(`INSERT OR IGNORE INTO chat_files
      SELECT COALESCE((SELECT c.id FROM file_revisions r JOIN chats c ON c.id=r.chat_id WHERE c.project_id=f.project_id AND r.path=f.path ORDER BY r.created_at DESC LIMIT 1),
        (SELECT id FROM chats WHERE project_id=f.project_id ORDER BY created_at,rowid LIMIT 1)),path,content,updated_at
      FROM files f WHERE NOT EXISTS(SELECT 1 FROM migrations WHERE name='chat-files-v1');
      INSERT OR IGNORE INTO migrations VALUES('chat-files-v1');`);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  return db;
}

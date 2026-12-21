import { visualTarget } from '../shared/selection.js';
import { Router } from 'express';
import { z } from 'zod';
import { all, one, run, id, transaction, audit, databaseSql } from './db.js';
import { filesFor } from './files.js';
import { access } from './auth.js';
import { enqueue } from './jobs.js';
import { track } from './telemetry.js';
export function defaultChat(projectId: string, userId: string) {
  let chat = one('SELECT * FROM chats WHERE project_id=? ORDER BY created_at LIMIT 1', projectId);
  if (!chat) {
    const p = access(projectId, userId);
    const now = Date.now();
    const chatId = id();
    run(
      'INSERT INTO chats(id,project_id,owner_id,name,archived,created_at,updated_at) VALUES(?,?,?,?,?,?,?)',
      chatId,
      projectId,
      userId,
      p.name,
      0,
      now,
      now,
    );
    chat = one('SELECT * FROM chats WHERE id=?', chatId);
    run('UPDATE messages SET chat_id=? WHERE project_id=? AND chat_id IS NULL', chatId, projectId);
  }
  return chat!;
}
export function chatAccess(chatId: string, userId: string, write = false) {
  const chat = one(
    'SELECT c.*,p.name project_name,p.is_workspace FROM chats c JOIN projects p ON p.id=c.project_id WHERE c.id=?',
    chatId,
  );
  if (!chat) throw Object.assign(new Error('Conversation not found'), { status: 404 });
  access(chat.project_id, userId, write);
  return chat;
}
export const chatRouter = Router();
chatRouter.get('/chats', (req, res) => {
  const { q, projectId, archived } = z
    .object({
      q: z.string().max(200).default(''),
      projectId: z.string().optional(),
      archived: z.enum(['true', 'false']).default('false'),
    })
    .parse(req.query);
  if (projectId) access(projectId, req.user.id);
  res.json(
    all(
      `SELECT c.*,p.name project_name,p.is_workspace,
       CASE WHEN p.owner_id=? THEN 'owner' ELSE m.role END AS project_role
       FROM chats c JOIN projects p ON p.id=c.project_id
       LEFT JOIN members m ON m.project_id=p.id AND m.user_id=?
       WHERE (p.owner_id=? OR m.user_id IS NOT NULL)
       AND c.archived=? AND ((CAST(? AS TEXT) IS NULL AND p.archived=0) OR p.id=?)
       AND (?='' OR ${databaseSql.substringPosition}(lower(c.name),lower(?))>0 OR EXISTS(
         SELECT 1 FROM messages msg WHERE msg.chat_id=c.id AND ${databaseSql.substringPosition}(lower(msg.content),lower(?))>0))
       ORDER BY c.pinned DESC,c.updated_at DESC,c.id ${projectId ? '' : 'LIMIT 200'}`,
      req.user.id,
      req.user.id,
      req.user.id,
      Number(archived === 'true'),
      projectId ?? null,
      projectId ?? null,
      q,
      q,
      q,
    ),
  );
});
chatRouter.post('/chats', (req, res) => {
  const b = z
    .object({
      projectId: z.string().uuid().optional(),
      name: z.string().trim().min(1).max(100).default('New conversation'),
      kind: z.enum(['app', 'image', 'video']).default('app'),
    })
    .parse(req.body);
  if (one('SELECT COUNT(*) n FROM chats WHERE owner_id=?', req.user.id)!.n >= 1000)
    throw Object.assign(new Error('Your workspace has reached its conversation limit'), {
      status: 409,
    });
  const chat = transaction(() => {
    const now = Date.now();
    let projectId = b.projectId;
    if (projectId) {
      const p = access(projectId, req.user.id, true);
      if (p.archived) throw Object.assign(new Error('Restore this project first'), { status: 409 });
    } else {
      projectId = id();
      run(
        'INSERT INTO projects(id,owner_id,name,kind,description,is_workspace,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)',
        projectId,
        req.user.id,
        b.name,
        b.kind,
        '',
        1,
        now,
        now,
      );
    }
    const chatId = id();
    run(
      'INSERT INTO chats(id,project_id,owner_id,name,archived,created_at,updated_at) VALUES(?,?,?,?,?,?,?)',
      chatId,
      projectId,
      req.user.id,
      b.name,
      0,
      now,
      now,
    );
    run('UPDATE chats SET kind=? WHERE id=?', b.kind === 'app' ? 'chat' : b.kind, chatId);
    if(b.projectId) run('INSERT INTO chat_files SELECT ?,path,content,updated_at FROM files WHERE project_id=?',chatId,projectId);
    audit(req.user.id, 'chat.create', chatId);
    return chatAccess(chatId, req.user.id);
  });
  track('conversation_created', req.user.id, {
    projectId: chat.project_id,
    chatId: chat.id,
    kind: b.kind,
  });
  res.status(201).json(chat);
});
chatRouter.get('/chats/:id', (req, res) =>
  res.json(chatAccess(String(req.params.id), req.user.id)),
);
chatRouter.patch('/chats/:id', (req, res) => {
  const c = chatAccess(String(req.params.id), req.user.id, true);
  const b = z
    .object({
      name: z.string().trim().min(1).max(100).optional(),
      archived: z.boolean().optional(),
      pinned: z.boolean().optional(),
      draft: z.string().max(16000).optional(),
    })
    .parse(req.body);
  run(
    'UPDATE chats SET name=?,archived=?,pinned=? WHERE id=?',
    b.name || c.name,
    b.archived === undefined ? c.archived : Number(b.archived),
    b.pinned === undefined ? c.pinned : Number(b.pinned),
    c.id,
  );
  if (b.draft !== undefined) run('UPDATE chats SET draft=? WHERE id=?', b.draft, c.id);
  res.json(chatAccess(c.id, req.user.id));
});
chatRouter.post('/chats/:id/move', (req, res) => {
  const chat = chatAccess(String(req.params.id), req.user.id, true);
  const source = access(chat.project_id, req.user.id, true);
  const { projectId } = z.object({ projectId: z.string().uuid() }).parse(req.body);
  const target = access(projectId, req.user.id, true);
  if (source.role !== 'owner' || target.role !== 'owner' || chat.owner_id !== req.user.id)
    throw Object.assign(new Error('You must own this conversation and both projects to move it'), {
      status: 403,
    });
  if (source.is_workspace || target.is_workspace || target.archived)
    throw Object.assign(new Error('Choose an active project to move this conversation'), {
      status: 409,
    });
  if (source.id === target.id) {
    res.json(chat);
    return;
  }
  if (
    one("SELECT id FROM jobs WHERE chat_id=? AND status IN ('queued','running','waiting')", chat.id)
  )
    throw Object.assign(new Error('Finish the active run before moving this conversation'), {
      status: 409,
    });
  transaction(() => {
    run('DELETE FROM publications WHERE chat_id=?', chat.id);
    run('UPDATE chats SET project_id=? WHERE id=?', target.id, chat.id);
    run('UPDATE messages SET project_id=? WHERE chat_id=?', target.id, chat.id);
    run('UPDATE jobs SET project_id=? WHERE chat_id=?', target.id, chat.id);
    run('UPDATE file_revisions SET project_id=? WHERE chat_id=?', target.id, chat.id);
    audit(req.user.id, 'chat.move', chat.id);
  });
  res.json(chatAccess(chat.id, req.user.id));
});
chatRouter.delete('/chats/:id', (req, res) => {
  const c = chatAccess(String(req.params.id), req.user.id, true);
  const p = access(c.project_id, req.user.id, true);
  if (c.owner_id !== req.user.id && p.role !== 'owner')
    throw Object.assign(new Error('Only the conversation or project owner can delete it'), {
      status: 403,
    });
  if (one("SELECT id FROM jobs WHERE chat_id=? AND status IN ('queued','running','waiting')", c.id))
    throw Object.assign(new Error('Stop the active run first'), { status: 409 });
  if (c.is_workspace) run('DELETE FROM projects WHERE id=?', c.project_id);
  else run('DELETE FROM chats WHERE id=?', c.id);
  audit(req.user.id, 'chat.delete', c.id);
  res.json({ ok: true });
});
const messagesFor = (id: string) =>
  all('SELECT * FROM messages WHERE chat_id=? ORDER BY created_at,rowid', id);
const jobsFor = (id: string) =>
  all('SELECT * FROM jobs WHERE chat_id=? ORDER BY created_at DESC LIMIT 100', id);
chatRouter.get('/chats/:id/snapshot', (req, res) => {
  const chat = chatAccess(req.params.id, req.user.id);
  const project = access(chat.project_id, req.user.id);
  res.set('Cache-Control', 'no-store').json({
    chat,
    project,
    files: filesFor(project.id, chat.id).list(),
    messages: messagesFor(chat.id),
    jobs: jobsFor(chat.id),
  });
});
chatRouter.get('/chats/:id/messages', (req, res) => {
  const c = chatAccess(String(req.params.id), req.user.id);
  res.json(messagesFor(c.id));
});
chatRouter.get('/chats/:id/jobs', (req, res) => {
  const c = chatAccess(String(req.params.id), req.user.id);
  res.json(jobsFor(c.id));
});
chatRouter.post('/chats/:id/jobs', (req, res) => {
  const c = chatAccess(String(req.params.id), req.user.id, true);
  if (c.archived)
    throw Object.assign(new Error('Restore this conversation first'), { status: 409 });
  const b = z
    .object({
      kind: z.enum(['chat', 'agent', 'image', 'video']),
      prompt: z.string().trim().min(1).max(16000),
      config: z
        .object({
          model: z.string().max(40).optional(),
          target: visualTarget.optional(),
          referenceJobId: z.string().uuid().optional(),
          allowExecution: z.boolean().optional(),
          pluginIds: z.array(z.string()).max(20).optional(),
          imageSize: z.enum(['1K', '2K', '4K']).optional(),
          videoQuality: z.enum(['flash', '720p', '1080p', '4k']).optional(),
          duration: z.union([z.literal(3), z.literal(5), z.literal(10)]).optional(),
          imageSource: z.enum(['auto', 'higgsfield']).optional(),
          ratio: z.enum(['square', 'portrait', 'landscape']).optional(),
        })
        .default({}),
    })
    .parse(req.body);
  if (b.config.target) {
    const target = b.config.target;
    if (b.kind !== 'agent' || b.config.allowExecution)
      return res
        .status(400)
        .json({ error: 'Visual edits require Build mode without command execution.' });
    const file = one(
      'SELECT updated_at FROM chat_files WHERE chat_id=? AND path=?',
      c.id,
      target.path,
    );
    if (!file || file.updated_at !== target.revision)
      return res
        .status(409)
        .json({ error: 'This preview changed. Reload it and select the element again.' });
  }
  if (c.name === 'New conversation')
    run('UPDATE chats SET name=? WHERE id=?', b.prompt.split('\n')[0].slice(0, 80), c.id);
  res.status(202).json(
    enqueue(req.user, c.project_id, b.kind, b.prompt, {
      ...b.config,
      chatId: c.id,
      requestId: String(res.getHeader('X-Request-ID')),
      model: b.config.model || 'auto',
    }),
  );
});
chatRouter.get('/jobs/:id/activity', (req, res) => {
  const job = one('SELECT * FROM jobs WHERE id=?', String(req.params.id));
  if (!job) throw Object.assign(new Error('Run not found'), { status: 404 });
  access(job.project_id, req.user.id);
  res.json({
    job,
    events: all('SELECT * FROM events WHERE job_id=? ORDER BY id', job.id),
    changes: all(
      'SELECT id,path,previous_content,content,created_at FROM file_revisions WHERE job_id=? ORDER BY created_at',
      job.id,
    ),
  });
});

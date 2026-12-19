import { Router } from 'express';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { z } from 'zod';
import { all, one, run, transaction, id, audit } from './db.js';
import { access } from './auth.js';
import { accountToken } from './connections.js';
import { recordCost, reserve, settle } from './budget.js';
import { postCost } from './costs.js';
import { fail } from './policy.js';
import type { ToolDefinition } from './providers.js';

const kinds = ['youtube', 'instagram', 'drive', 'higgsfield'] as const;
const proposal = z
  .object({
    provider: z.enum(kinds),
    connectionId: z.string().uuid().optional(),
    jobId: z.string().uuid().optional(),
    title: z.string().trim().min(1).max(2200),
    mediaUrl: z.url().startsWith('https://').optional(),
  })
  .strict();
function connections(uid: string) {
  return all(
    "SELECT id,provider FROM connections WHERE user_id=? AND status='connected' AND provider IN ('drive','youtube','instagram','higgsfield')",
    uid,
  );
}
function library(uid: string, project?: string) {
  const sql =
    "SELECT j.id,j.kind, j.project_id, j.created_at FROM jobs j JOIN projects p ON p.id=j.project_id WHERE j.user_id=? AND j.status='completed' AND j.kind IN ('video','image') AND p.archived=0";
  return all(
    sql + (project ? ' AND j.project_id=?' : '') + ' ORDER BY j.created_at DESC LIMIT 40',
    uid,
    ...(project ? [project] : []),
  ).filter((row) => {
    try {
      access(row.project_id, uid);
      return true;
    } catch {
      return false;
    }
  });
}
export function transferTools(uid: string, project: string): ToolDefinition[] {
  const accounts = connections(uid);
  if (!accounts.length) return [];
  const media = library(uid, project).map(({ id, kind }) => ({ id, kind }));
  return [
    {
      name: 'prepare_delivery',
      description:
        'Only when explicitly requested, prepare a draft for review. Never uploads or publishes. Tell the user to review in Connectors (/connect). Use title as caption for Instagram (needs public HTTPS JPEG URL), prompt for Higgsfield, or filename/title for Drive or private YouTube. Use jobId from these completed project assets, newest first: ' +
        JSON.stringify(media) +
        '. If missing, leave jobId out for the user to choose the file.',
      parameters: {
        type: 'object',
        properties: {
          provider: { type: 'string', enum: [...new Set(accounts.map((a) => a.provider))] },
          title: { type: 'string' },
          mediaUrl: { type: 'string' },
          jobId: { type: 'string' },
        },
        required: ['provider', 'title'],
        additionalProperties: false,
      },
    },
  ];
}
function asset(uid: string, jobId: string, provider: string, project?: string) {
  const j = one(
    "SELECT id,kind,result,project_id FROM jobs WHERE id=? AND user_id=? AND status='completed' AND kind IN ('image','video')",
    jobId,
    uid,
  );
  if (!j || (project && j.project_id !== project)) fail('Media unavailable', 404);
  access(j.project_id, uid);
  const ext = JSON.parse(j.result || '{}').extension;
  if (!['png', 'webp', 'jpg', 'mp4'].includes(ext) || (provider === 'youtube' && ext !== 'mp4'))
    fail('Select compatible media', 400);
  return { ext, mime: ext === 'mp4' ? 'video/mp4' : ext === 'jpg' ? 'image/jpeg' : 'image/' + ext };
}
export function prepareAction(uid: string, raw: unknown, project?: string) {
  const body = proposal.parse(raw);
  const matches = connections(uid).filter(
    (a) => a.provider === body.provider && (!body.connectionId || body.connectionId === a.id),
  );
  if (matches.length !== 1) fail('Choose one connected account in Connectors', 409);
  const key = id(),
    now = Date.now(),
    destination = matches[0].id;
  if (body.provider === 'instagram') {
    if (!body.mediaUrl) fail('Supply a public HTTPS image URL for Instagram', 400);
    run(
      "INSERT INTO social_posts(id,user_id,connection_id,content,media_url,status,created_at,updated_at) VALUES(?,?,?,?,?,'draft',?,?)",
      key,
      uid,
      destination,
      body.title,
      body.mediaUrl,
      now,
      now,
    );
  } else {
    if (body.provider === 'youtube' && (body.title.length > 100 || /[<>]/.test(body.title)))
      fail('Use a YouTube title of 100 characters or fewer without angle brackets.', 400);
    if (body.jobId) asset(uid, body.jobId, body.provider, project);
    run(
      "INSERT INTO transfer_requests(id,user_id,connection_id,job_id,title,status,created_at) VALUES(?,?,?,?,?,'pending',?)",
      key,
      uid,
      destination,
      body.jobId || null,
      body.title,
      now,
    );
  }
  audit(uid, 'delivery.prepare', key);
  return { id: key, status: 'Awaiting user review in Connectors', url: '/connect' };
}

async function google(token: string, url: string, init: RequestInit = {}) {
  const target = new URL(url);
  if (
    target.protocol !== 'https:' ||
    !target.hostname.endsWith('.googleapis.com') ||
    target.username ||
    target.password ||
    target.port
  )
    fail('Invalid Google upload destination', 502);
  const response = await fetch(target, {
    ...init,
    headers: { Authorization: 'Bearer ' + token, ...init.headers },
    redirect: 'error',
    signal: AbortSignal.timeout(120000),
  });
  if (!response.ok) fail('Google did not confirm the request. Check the connected account.', 502);
  return response;
}
export const transferRouter = Router();
transferRouter.get('/transfers', (req, res) => {
  const uid = req.user.id;
  res.json({
    media: library(uid),
    requests: all(
      "SELECT r.*,c.provider,c.account_name FROM transfer_requests r JOIN connections c ON c.id=r.connection_id AND c.user_id=r.user_id WHERE r.user_id=? ORDER BY CASE WHEN r.status='pending' THEN 0 ELSE 1 END,r.created_at DESC LIMIT 60",
      uid,
    ),
  });
});
transferRouter.post('/transfers', (req, res) => res.json(prepareAction(req.user.id, req.body)));
transferRouter.delete('/transfers/:id', (req, res) => {
  if (
    !run(
      "DELETE FROM transfer_requests WHERE id=? AND user_id=? AND status='pending'",
      String(req.params.id),
      req.user.id,
    ).changes
  )
    fail('Draft unavailable', 404);
  res.json({ ok: true });
});
function connected(uid: string, id: string) {
  const account = one(
    "SELECT * FROM connections WHERE id=? AND user_id=? AND status='connected'",
    id,
    uid,
  );
  if (!account) fail('Reconnect this account', 403);
  const scope = account.provider === 'youtube' ? 'youtube.upload' : 'drive.file';
  if (
    !String(account.scopes)
      .split(' ')
      .includes('https://www.googleapis.com/auth/' + scope)
  )
    fail('Reconnect to grant upload permission.', 403);
  return account;
}
transferRouter.get('/drive/:id/files', async (req, res) => {
  const a = connected(req.user.id, String(req.params.id));
  if (a.provider !== 'drive') fail('Choose a Drive account', 400);
  const token = await accountToken(a);
  const response = await google(
    token,
    'https://www.googleapis.com/drive/v3/files?q=trashed%3Dfalse&orderBy=modifiedTime%20desc&pageSize=50&fields=files(id,name,webViewLink)',
  );
  res.json(await response.json());
});
transferRouter.post('/drive/:id/rename', async (req, res) => {
  const a = connected(req.user.id, String(req.params.id));
  if (a.provider !== 'drive') fail('Choose a Drive account', 400);
  const { file, name } = z
    .object({ file: z.string().regex(/^[\w-]+$/), name: z.string().trim().min(1).max(200) })
    .parse(req.body);
  const token = await accountToken(a);
  await google(token, 'https://www.googleapis.com/drive/v3/files/' + file, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  audit(req.user.id, 'drive.rename', file);
  res.json({ ok: true });
});
transferRouter.post('/transfers/:id/confirm', async (req, res) => {
  const uid = req.user.id;
  const { confirmed, jobId } = z
    .object({ confirmed: z.literal(true), jobId: z.string().uuid().optional() })
    .parse(req.body);
  const draft = one(
    "SELECT * FROM transfer_requests WHERE id=? AND user_id=? AND status='pending'",
    String(req.params.id),
    uid,
  );
  if (!draft || !confirmed) fail('Draft unavailable', 409);
  const account = one(
    "SELECT * FROM connections WHERE id=? AND user_id=? AND status='connected'",
    draft.connection_id,
    uid,
  );
  if (!account) fail('Reconnect the account first', 403);
  const key = draft.id;
  const claim = () => {
    if (
      !run("UPDATE transfer_requests SET status='sending' WHERE id=? AND status='pending'", key)
        .changes
    )
      fail('Already submitted', 409);
  };
  if (account.provider === 'higgsfield') {
    const { chatId } = z.object({ chatId: z.string().uuid() }).parse(req.body);
    const chat = one('SELECT project_id FROM chats WHERE owner_id=? AND id=?', uid, chatId);
    if (!chat) fail('Choose an owned chat', 404);
    const { enqueue } = await import('./jobs.js');
    claim();
    try {
      const result = enqueue(req.user, chat.project_id, 'image', draft.title, {
        chatId,
        imageSource: 'higgsfield',
      });
      run("UPDATE transfer_requests SET status='submitted',remote_id=? WHERE id=?", result.id, key);
      res.json(result);
    } catch (error) {
      run("UPDATE transfer_requests SET status='pending' WHERE id=?", key);
      throw error;
    }
    return;
  }
  const a = connected(uid, draft.connection_id),
    youtube = a.provider === 'youtube';
  if (!youtube && a.provider !== 'drive') fail('Unsupported destination', 400);
  const file = draft.job_id || jobId;
  if (!file) fail('Choose a file to upload', 400);
  const { ext, mime } = asset(uid, file, a.provider);
  const price = postCost(a.provider),
    ref = 'delivery:' + key;
  transaction(() => {
    claim();
    reserve(uid, ref, 'transfer', price);
  });
  let sent = false;
  try {
    const data = await readFile(
      join(resolve(process.env.MEDIA_PATH || './data/media'), file + '.' + ext),
    );
    const token = await accountToken(a);
    const init = await google(
      token,
      youtube
        ? 'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status&notifySubscribers=false'
        : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-upload-content-length': String(data.length),
          'x-upload-content-type': mime,
        },
        body: JSON.stringify(
          youtube
            ? { snippet: { title: draft.title }, status: { privacyStatus: 'private' } }
            : { name: draft.title.endsWith('.' + ext) ? draft.title : draft.title + '.' + ext },
        ),
      },
    );
    const url = init.headers.get('location');
    if (!url) fail('Upload session unavailable', 502);
    connected(uid, a.id);
    asset(uid, file, a.provider);
    sent = true;
    const upload = await google(token, url, {
      method: 'PUT',
      headers: { 'content-type': mime },
      body: new Uint8Array(data),
    });
    const remote = z.object({ id: z.string().min(1) }).parse(await upload.json());
    transaction(() => {
      recordCost(ref, a.provider, 'File upload', price, 'confirmed transfer');
      settle(ref);
      run(
        "UPDATE transfer_requests SET status='completed',remote_id=?,job_id=? WHERE id=?",
        remote.id,
        file,
        key,
      );
      audit(uid, 'delivery.complete', key);
    });
    res.json({ id: remote.id });
  } catch (error) {
    transaction(() => {
      if (sent) recordCost(ref, a.provider, 'File upload', null, 'confirmation missing');
      settle(ref);
      run("UPDATE transfer_requests SET status='review' WHERE id=?", key);
    });
    throw error;
  }
});

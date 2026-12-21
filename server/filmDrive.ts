import express, { Router } from 'express';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { accountToken } from './connections.js';
import { one } from './db.js';
import { localMode } from './auth.js';
import { fail } from './policy.js';

const root = 'https://www.googleapis.com/drive/v3/files';
const upload = 'https://www.googleapis.com/upload/drive/v3/files';
export const localEditor = (uid: string) =>
  localMode &&
  uid === 'local' &&
  process.env.NODE_ENV !== 'production' &&
  !process.env.DATABASE_URL;
export const filmDrive = Router();
const identity = (uid: string) =>
  createHash('sha256')
    .update('film:' + uid)
    .digest('hex');
function account(uid: string, connection: string) {
  const row = one(
    "SELECT * FROM connections WHERE user_id=? AND id=? AND provider='drive' AND status='connected'",
    uid,
    connection,
  );
  if (!row || !row.scopes?.split(' ').includes('https://www.googleapis.com/auth/drive.file'))
    fail('Connect Google Drive to use the video editor.', 403);
  return row;
}
filmDrive.use(['/film-drive', '/editor'], (req, res, next) => {
  // Linked desktop sessions need templates and AI planning without a Drive grant.
  // Access to the separate Drive endpoints still requires the user's OAuth scope.
  if (req.baseUrl.endsWith('/editor') && (localEditor(req.user.id) || req.desktopSession)) return next();
  const key =
    req.get('X-Runly-Drive') ||
    (req.baseUrl.endsWith('/editor')
      ? one(
          "SELECT id FROM connections WHERE user_id=? AND provider='drive' AND status='connected' ORDER BY created_at DESC LIMIT 1",
          req.user.id,
        )?.id
      : null);
  res.locals.drive = account(req.user.id, key || '');
  res.set('Cache-Control', 'private, no-store');
  next();
});
const fileId = z.string().regex(/^[a-zA-Z0-9_-]{1,160}$/);
async function request(token: string, url: string, init: RequestInit = {}) {
  const response = await fetch(url, {
    ...init,
    redirect: 'error',
    signal: AbortSignal.timeout(90000),
    headers: { Authorization: 'Bearer ' + token, ...init.headers },
  });
  if (!response.ok)
    fail(
      response.status === 401
        ? 'Reconnect Drive.'
        : 'Google Drive could not complete this operation. Check access and storage.',
      response.status === 404 ? 404 : 502,
    );
  return response;
}
const fields = 'id,name,size,appProperties,ownedByMe,trashed,mimeType';
async function owned(token: string, id: string, uid: string) {
  const file = await (
    await request(token, root + '/' + fileId.parse(id) + '?fields=' + fields)
  ).json();
  if (!file.ownedByMe || file.trashed || file.appProperties?.runlyFilm !== identity(uid))
    fail('File unavailable.', 404);
  return file;
}
filmDrive.get('/film-drive', async (req, res) => {
  const token = await accountToken(res.locals.drive);
  const files = [];
  let next = '';
  do {
    const params = new URLSearchParams({
      q:
        "trashed=false and 'me' in owners and appProperties has { key='runlyFilm' and value='" +
        identity(req.user.id) +
        "' }",
      fields: 'nextPageToken,files(' + fields + ')',
      orderBy: 'modifiedTime desc',
      pageSize: '100',
      ...(next ? { pageToken: next } : {}),
    });
    const data = await (await request(token, root + '?' + params)).json();
    files.push(...data.files);
    next = data.nextPageToken;
  } while (next && files.length < 500);
  if (next) fail('Archive older Runly drafts in Drive before continuing.', 409);
  res.json(files);
});
filmDrive.get('/film-drive/:id', async (req, res) => {
  const token = await accountToken(res.locals.drive),
    file = await owned(token, req.params.id, req.user.id);
  const max = file.appProperties.kind === 'draft' ? 64000 : 63 * 1024 * 1024;
  if (!(Number(file.size) > 0 && Number(file.size) <= max)) fail('Unexpected file size.', 422);
  const data = await request(token, root + '/' + file.id + '?alt=media');
  res
    .type(file.appProperties.kind === 'draft' ? 'application/json' : 'video/mp4')
    .send(Buffer.from(await data.arrayBuffer()));
});
filmDrive.delete('/film-drive/:id', async (req, res) => {
  const token = await accountToken(res.locals.drive),
    file = await owned(token, req.params.id, req.user.id);
  await request(token, root + '/' + file.id, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ trashed: true }),
  });
  res.json({ ok: true });
});
filmDrive.post(
  '/film-drive',
  express.raw({ type: 'application/octet-stream', limit: '63mb', inflate: false }),
  async (req, res) => {
    const info = z
      .object({
        kind: z.enum(['draft', 'source']),
        key: z.uuid(),
        name: z.string().min(1).max(255),
        update: fileId.optional(),
        source: z.coerce.number().int().min(0).max(11).optional(),
      })
      .parse(req.query);
    const token = await accountToken(res.locals.drive);
    const draft = info.kind === 'draft';
    const bytes = req.body;
    if (
      !Buffer.isBuffer(bytes) ||
      !bytes.length ||
      (draft
        ? bytes.length > 64000
        : bytes.toString('ascii', 4, 8) !== 'ftyp' || info.source == null)
    )
      fail('Invalid Drive file.');
    if (info.update) {
      const old = await owned(token, info.update, req.user.id);
      if (!draft || old.appProperties.kind !== 'draft' || old.appProperties.key !== info.key)
        fail('Draft mismatch.', 409);
    }
    const mimeType = draft ? 'application/json' : 'video/mp4';
    const appProperties = {
      runlyFilm: identity(req.user.id),
      kind: info.kind,
      key: info.key,
      ...(!draft ? { source: String(info.source) } : {}),
    };
    const session = await request(
      token,
      upload + (info.update ? '/' + info.update : '') + '?uploadType=resumable&fields=id',
      {
        method: info.update ? 'PATCH' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Upload-Content-Type': mimeType,
          'X-Upload-Content-Length': String(bytes.length),
        },
        body: JSON.stringify({
          name: info.name + (draft ? '.runly.json' : ''),
          appProperties,
          mimeType,
        }),
      },
    );
    const location = new URL(session.headers.get('location') || '');
    if (
      location.origin !== 'https://www.googleapis.com' ||
      !location.pathname.startsWith('/upload/drive/v3/files')
    )
      fail('Drive upload session unavailable.', 502);
    const done = await request(token, location.href, {
      method: 'PUT',
      headers: { 'Content-Type': mimeType },
      body: new Uint8Array(bytes),
    });
    res.json({ id: fileId.parse((await done.json()).id) });
  },
);

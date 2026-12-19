import { inspectable } from './picker.js';
import { assemblePage } from './preview.js';
import { Router, type Response } from 'express';
import { z } from 'zod';
import { chatAccess } from './chats.js';
import { access } from './auth.js';
import { audit, id, one, run, transaction } from './db.js';

const pathSchema = z
  .string()
  .min(1)
  .max(200)
  .regex(/\.html$/i);
export const publications = Router();
function sendPage(res: Response, content: string) {
  res.set({
    'Content-Security-Policy':
      "sandbox allow-scripts allow-forms; default-src 'none'; script-src 'unsafe-inline' data:; style-src 'unsafe-inline' data:; img-src data:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'",
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Robots-Tag': 'noindex',
  });
  res.type('html').send(content);
}
function page(chatId: string, path?: string, interactive = false) {
  const file = path
    ? one('SELECT path,content FROM chat_files WHERE chat_id=? AND path=?', chatId, path)
    : one(
        "SELECT path,content FROM chat_files WHERE chat_id=? AND lower(path) LIKE '%.html' ORDER BY path='index.html' DESC,path LIMIT 1",
        chatId,
      );
  if (!file) throw Object.assign(new Error('No HTML preview is available'), { status: 404 });
  return assemblePage(chatId, file.path, file.content, interactive);
}
publications.get('/chats/:id/preview', (req, res) => {
  const chat = chatAccess(req.params.id, req.user.id);
  const content = page(chat.id, pathSchema.optional().parse(req.query.path), true);
  sendPage(res, req.query.inspect === '1' ? inspectable(content) : content);
});
function current(chatId: string) {
  return one('SELECT id,path,published_at,views FROM publications WHERE chat_id=?', chatId) || null;
}
publications.get('/chats/:id/publication', (req, res) => {
  const chat = chatAccess(req.params.id, req.user.id);
  res.json(current(chat.id));
});
publications.put('/chats/:id/publication', (req, res) => {
  const chat = chatAccess(req.params.id, req.user.id, true);
  const project = access(chat.project_id, req.user.id);
  if (project.role !== 'owner' || chat.archived || project.archived)
    return res.status(403).json({ error: 'Only the owner of an active project can publish.' });
  const { path } = z.strictObject({ path: pathSchema }).parse(req.body);
  transaction(() => {
    const content = page(chat.id, path);
    run(
      `INSERT INTO publications(chat_id,id,path,content,published_at,views) VALUES(?,?,?,?,?,0)
      ON CONFLICT(chat_id) DO UPDATE SET path=excluded.path,content=excluded.content,published_at=excluded.published_at,views=0`,
      chat.id,
      id(),
      path,
      content,
      Date.now(),
    );
    audit(req.user.id, 'page.publish', chat.id);
  });
  res.json(current(chat.id));
});
publications.delete('/chats/:id/publication', (req, res) => {
  const chat = chatAccess(req.params.id, req.user.id, true);
  if (access(chat.project_id, req.user.id).role !== 'owner')
    return res.status(403).json({ error: 'Only the owner can unpublish.' });
  transaction(() => {
    run('DELETE FROM publications WHERE chat_id=?', chat.id);
    audit(req.user.id, 'page.unpublish', chat.id);
  });
  res.json({ ok: true });
});
publications.get('/published/:id', (req, res) => {
  const snapshot = one('SELECT chat_id,content FROM publications WHERE id=?', req.params.id);
  if (!snapshot) return res.status(404).json({ error: 'Publication unavailable' });
  const chat = chatAccess(snapshot.chat_id, req.user.id);
  if (chat.archived || access(chat.project_id, req.user.id).archived)
    return res.status(404).json({ error: 'Publication unavailable' });
  if (req.method === 'GET') run('UPDATE publications SET views=views+1 WHERE id=?', req.params.id);
  const badge =
    '<a href="/" style="position:fixed;bottom:14px;right:14px;z-index:2147483647;display:inline-flex;align-items:center;gap:6px;background:#202126;color:#c9cbd2;text-decoration:none;padding:10px 15px;border-radius:24px;font:500 13px system-ui;box-shadow:0 4px 16px #0002"><span>Made with</span><strong style="color:white">Runly</strong></a>';
  sendPage(
    res,
    /<\/body>/i.test(snapshot.content)
      ? snapshot.content.replace(/<\/body>/i, badge + '</body>')
      : snapshot.content,
  );
});

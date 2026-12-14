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
      "sandbox allow-scripts allow-forms; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'",
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Robots-Tag': 'noindex',
  });
  res.type('html').send(content);
}
function page(chatId: string, path?: string) {
  const file = path
    ? one('SELECT content FROM chat_files WHERE chat_id=? AND path=?', chatId, path)
    : one(
        "SELECT content FROM chat_files WHERE chat_id=? AND lower(path) LIKE '%.html' ORDER BY path='index.html' DESC,path LIMIT 1",
        chatId,
      );
  if (!file) throw Object.assign(new Error('No HTML preview is available'), { status: 404 });
  return file.content;
}
publications.get('/chats/:id/preview', (req, res) => {
  const chat = chatAccess(req.params.id, req.user.id);
  sendPage(res, page(chat.id, pathSchema.optional().parse(req.query.path)));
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
  sendPage(res, snapshot.content);
});

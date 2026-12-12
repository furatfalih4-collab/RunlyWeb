import { Router } from 'express';
import { z } from 'zod';
import { all, id, one, run, databaseSql } from './db.js';
import { track } from './telemetry.js';

export const feedbackRouter = Router();
const category = z.enum(['bug', 'feature']);
const create = z.object({
  category,
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().min(10).max(2000),
});
const boardItem = `SELECT f.id,f.category,f.title,f.description,f.created_at,
 (SELECT COUNT(*) FROM feedback_votes v WHERE v.feedback_id=f.id) votes,
 CAST(EXISTS(SELECT 1 FROM feedback_votes v WHERE v.feedback_id=f.id AND v.user_id=?) AS INTEGER) voted,
 CAST(f.author_id=? AS INTEGER) own
 FROM feedback f WHERE f.hidden=0`;

feedbackRouter.get('/feedback', (req, res) => {
  const query = z
    .object({
      category: category.optional(),
      q: z.string().trim().max(120).default(''),
      sort: z.enum(['top', 'recent']).default('top'),
      offset: z.coerce.number().int().min(0).max(10000).default(0),
    })
    .parse(req.query);
  const rows = all(
    boardItem +
      ` AND (CAST(? AS TEXT) IS NULL OR f.category=?) AND (${databaseSql.substringPosition}(lower(f.title),lower(?))>0 OR ${databaseSql.substringPosition}(lower(f.description),lower(?))>0)` +
      (query.sort === 'top'
        ? ' ORDER BY votes DESC,f.created_at DESC,f.id'
        : ' ORDER BY f.created_at DESC,f.id') +
      ' LIMIT 31 OFFSET ?',
    req.user.id,
    req.user.id,
    query.category || null,
    query.category || null,
    query.q,
    query.q,
    query.offset,
  );
  res
    .set('Cache-Control', 'private, no-store')
    .json({ items: rows.slice(0, 30), more: rows.length > 30 });
});

feedbackRouter.post('/feedback', (req, res) => {
  const body = create.parse(req.body);
  const now = Date.now();
  const count = one<{ count: number }>(
    'SELECT COUNT(*) count FROM feedback WHERE author_id=? AND created_at>=?',
    req.user.id,
    now - 86400000,
  );
  if (count && count.count >= 10) {
    res.status(429).json({ error: 'You can add up to 10 feedback posts in a day.' });
    return;
  }
  const feedbackId = id();
  run(
    'INSERT INTO feedback(id,author_id,category,title,description,created_at) VALUES(?,?,?,?,?,?)',
    feedbackId,
    req.user.id,
    body.category,
    body.title,
    body.description,
    now,
  );
  track('feedback_submitted', req.user.id, { category: body.category, feedbackId });
  res.status(201).json(one(boardItem + ' AND f.id=?', req.user.id, req.user.id, feedbackId));
});

feedbackRouter.put('/feedback/:id/vote', (req, res) => {
  const feedbackId = z.uuid().parse(req.params.id);
  const { active } = z.object({ active: z.boolean() }).parse(req.body);
  if (!one('SELECT id FROM feedback WHERE id=? AND hidden=0', feedbackId)) {
    res.status(404).json({ error: 'This post is no longer on the board.' });
    return;
  }
  if (active)
    run('INSERT INTO feedback_votes VALUES(?,?) ON CONFLICT DO NOTHING', feedbackId, req.user.id);
  else run('DELETE FROM feedback_votes WHERE feedback_id=? AND user_id=?', feedbackId, req.user.id);
  res.json(one(boardItem + ' AND f.id=?', req.user.id, req.user.id, feedbackId));
});

feedbackRouter.delete('/feedback/:id', (req, res) => {
  const feedbackId = z.uuid().parse(req.params.id);
  const row = one<{ author_id: string }>(
    'SELECT author_id FROM feedback WHERE id=? AND hidden=0',
    feedbackId,
  );
  if (!row || (req.user.role !== 'admin' && row.author_id !== req.user.id)) {
    res.status(404).json({ error: 'This post is not available to remove.' });
    return;
  }
  run('UPDATE feedback SET hidden=1 WHERE id=?', feedbackId);
  res.json({ ok: true });
});

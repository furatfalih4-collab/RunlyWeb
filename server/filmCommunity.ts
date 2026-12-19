import { Router } from 'express';
import { z } from 'zod';
import { all, run, one, id } from './db.js';
import { fail } from './policy.js';
import { filmStyle } from '../shared/edit.js';

export const community = Router();
community.get('/editor/templates', (req, res) => {
  const rows = all(
    `SELECT t.id,t.name,t.category,t.style,CASE WHEN t.owner=? THEN 1 ELSE 0 END AS mine,
 (SELECT COUNT(*) FROM film_reactions r WHERE r.template=t.id AND r.kind='like') AS likes,
 (SELECT COUNT(*) FROM film_reactions r WHERE r.template=t.id AND r.kind='fork') AS forks,
 (SELECT COUNT(*) FROM film_reactions r WHERE r.template=t.id AND r.kind='like' AND r.member=?) AS liked
 FROM film_templates t ORDER BY t.created_at DESC LIMIT 200`,
    req.user.id,
    req.user.id,
  );
  res
    .set('Cache-Control', 'no-store')
    .json(rows.map((r) => ({ ...r, style: filmStyle.parse(JSON.parse(r.style)) })));
});
community.post('/editor/templates', (req, res) => {
  const { name, category, style } = z
    .object({
      name: z.string().trim().min(1).max(50),
      category: z.enum(['Motion graphics', 'Talking head', 'Film']),
      style: filmStyle,
    })
    .parse(req.body);
  if (one('SELECT COUNT(*) AS n FROM film_templates WHERE owner=?', req.user.id).n >= 20)
    fail('Remove a template before sharing another.', 409);
  const key = id();
  run(
    'INSERT INTO film_templates(id,owner,name,category,style,created_at) VALUES(?,?,?,?,?,?)',
    key,
    req.user.id,
    name,
    category,
    JSON.stringify(style),
    Date.now(),
  );
  res.json({ id: key });
});
community.post('/editor/templates/:id', (req, res) => {
  const key = z.uuid().parse(req.params.id);
  const { action } = z
    .object({ action: z.enum(['remove', 'like', 'unlike', 'fork']) })
    .parse(req.body);
  if (!one('SELECT id FROM film_templates WHERE id=?', key)) fail('Template is unavailable.', 404);
  if (action === 'remove') {
    if (!run('DELETE FROM film_templates WHERE id=? AND owner=?', key, req.user.id).changes)
      fail('Only the creator can remove this template.', 403);
  } else if (action === 'unlike')
    run(
      "DELETE FROM film_reactions WHERE template=? AND member=? AND kind='like'",
      key,
      req.user.id,
    );
  else
    run(
      'INSERT INTO film_reactions(template,member,kind) VALUES(?,?,?) ON CONFLICT DO NOTHING',
      key,
      req.user.id,
      action,
    );
  res.json({ ok: true });
});

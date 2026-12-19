import { Router } from 'express';
import { z } from 'zod';
import { id, all, one, run, transaction } from './db.js';
import { fail } from './policy.js';

const day = 86400000;
const input = z
  .object({
    title: z.string().trim().min(1).max(70),
    content: z.string().trim().min(1).max(10000),
    days: z.union([z.literal(1), z.literal(7)]),
    next_at: z.number().int().positive(),
  })
  .strict();

export const routineRouter = Router();
routineRouter.get('/routines', (req, res) => {
  res.json(
    all(
      'SELECT id,title,content,days,next_at,active,last_at FROM draft_routines WHERE user_id=? ORDER BY active DESC,next_at',
      req.user.id,
    ),
  );
});
routineRouter.post('/routines', (req, res) => {
  const body = input.parse(req.body);
  if (body.next_at <= Date.now() || body.next_at > Date.now() + 366 * day)
    fail('Choose a future start time within one year.');
  if (
    Number(
      one('SELECT COUNT(*) AS total FROM draft_routines WHERE user_id=?', req.user.id)?.total,
    ) >= 30
  )
    fail('Remove an automation before creating another one.', 409);
  const key = id();
  run(
    'INSERT INTO draft_routines(id,user_id,title,content,days,next_at) VALUES(?,?,?,?,?,?)',
    key,
    req.user.id,
    body.title,
    body.content,
    body.days,
    body.next_at,
  );
  res.status(201).json({ id: key });
});
function nextTime(start: number, days: number, now: number) {
  const interval = days * day;
  return start > now ? start : start + (Math.floor((now - start) / interval) + 1) * interval;
}
routineRouter.patch('/routines/:id', (req, res) => {
  const { active } = z.object({ active: z.boolean() }).strict().parse(req.body);
  const row = one(
    'SELECT * FROM draft_routines WHERE user_id=? AND id=?',
    req.user.id,
    req.params.id,
  );
  if (!row) fail('Automation not found', 404);
  run(
    'UPDATE draft_routines SET active=?,next_at=? WHERE id=? AND user_id=?',
    Number(active),
    active ? nextTime(row.next_at, row.days, Date.now()) : row.next_at,
    row.id,
    req.user.id,
  );
  res.json({ ok: true });
});
routineRouter.delete('/routines/:id', (req, res) => {
  if (
    !run('DELETE FROM draft_routines WHERE id=? AND user_id=?', req.params.id, req.user.id).changes
  )
    fail('Automation not found', 404);
  res.json({ ok: true });
});

// A missed interval produces one draft. Claim and insert together so retries cannot duplicate it.
export function createDueDrafts(now = Date.now()) {
  for (const row of all(
    'SELECT r.* FROM draft_routines r JOIN users u ON u.id=r.user_id WHERE r.active=1 AND r.next_at<=? AND u.suspended=0 ORDER BY r.next_at LIMIT 25',
    now,
  )) {
    transaction(() => {
      if (
        !run(
          'UPDATE draft_routines SET last_at=?,next_at=? WHERE id=? AND active=1 AND next_at=?',
          now,
          nextTime(row.next_at, row.days, now),
          row.id,
          row.next_at,
        ).changes
      )
        return;
      run(
        "INSERT INTO social_posts(id,user_id,content,status,created_at,updated_at) VALUES(?,?,?,'draft',?,?)",
        id(),
        row.user_id,
        row.content,
        now,
        now,
      );
    });
  }
}

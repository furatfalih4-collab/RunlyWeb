import { avatars } from '../shared/avatars.js';
import { Router } from 'express';
import { z } from 'zod';
import type { User } from '../shared/types.js';
import { one, run, all, transaction, audit, databaseSql } from './db.js';
import { fail } from './policy.js';
import { assignWaitlistAlias } from './waitlist-aliases.js';

import { policyVersion } from '../shared/access.js';
export function recordAcceptance(id: string, method: string, acceptedAt = Date.now()) {
  run(
    'INSERT INTO policy_acceptances VALUES(?,?,?,?) ON CONFLICT DO NOTHING',
    id,
    policyVersion,
    acceptedAt,
    method,
  );
}
export const waitingRoom = () =>
  process.env.NODE_ENV === 'production' || process.env.WAITLIST_ENABLED !== 'false';
export function needsAccess(user: User) {
  if (user.desktopAccess || user.role === 'admin' || !waitingRoom()) return false;
  return !one('SELECT 1 FROM waitlist WHERE user_id=? AND approved_at IS NOT NULL', user.id);
}
// Signal changes without sending roster data. Each reader fetches a fresh, permission-filtered page.
const watchers = new Set<() => void>();
let pending: ReturnType<typeof setTimeout> | undefined;
function notify() {
  if (!watchers.size || pending) return;
  pending = setTimeout(() => {
    pending = undefined;
    for (const signal of watchers) signal();
  }, 400);
}
export function enroll(userId: string) {
  if (!waitingRoom()) return;
  // Skip repeat sign-ins without consuming a new sequence number.
  const insertion = run(
    `INSERT INTO waitlist (user_id,joined_at)
       SELECT id,? FROM users WHERE id=? AND role!='admin'
       AND NOT EXISTS (SELECT 1 FROM waitlist WHERE user_id=users.id)`,
    Date.now(),
    userId,
  );
  if (insertion.changes) notify();
}

const paging = z.object({ offset: z.coerce.number().int().min(0).max(10000000).default(0) });
function roster(offset: number, admin: boolean) {
  const members = all(
    `SELECT w.position,w.joined_at,${admin ? 'u.email, w.approved_at,' : ''}
       CASE WHEN (w.visible=1 AND ${databaseSql.substringPosition}(u.name,'@')=0) OR ?=1 THEN u.name ELSE a.name END AS name,
       CASE WHEN (w.visible=1 AND ${databaseSql.substringPosition}(u.name,'@')=0) OR ?=1 THEN COALESCE(w.avatar,u.profile_avatar) ELSE NULL END AS avatar
     FROM waitlist w JOIN users u ON u.id=w.user_id
     LEFT JOIN waitlist_aliases a ON a.position=w.position ORDER BY w.position LIMIT 20 OFFSET ?`,
    Number(admin),
    Number(admin),
    offset,
  );
  for (const member of members) {
    if (member.name === null) member.name = assignWaitlistAlias(member.position) ?? null;
  }
  return { members, total: one('SELECT COUNT(*) AS total FROM waitlist')!.total };
}
export const queueRouter = Router();
queueRouter.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
export function queueSnapshot(user: User, offset?: number) {
  const mine = one(
    'SELECT position,visible,avatar,joined_at,(SELECT COUNT(*) FROM waitlist x WHERE x.position<w.position) AS idx FROM waitlist w WHERE user_id=?',
    user.id,
  );
  const myPage = mine ? Math.floor(mine.idx / 20) * 20 : 0;
  return {
    ...roster(offset ?? myPage, user.role === 'admin'),
    enabled: waitingRoom(),
    open: !needsAccess(user),
    position: mine?.position ?? null,
    myPage,
    visible: !!mine?.visible,
    avatar: mine?.avatar ?? null,
    joinedAt: mine?.joined_at ?? null,
  };
}
queueRouter.get('/', (req, res) =>
  res.json(queueSnapshot(req.user, paging.parse(req.query).offset)),
);
queueRouter.get('/updates', (_req, res) => {
  res.set({ 'Content-Type': 'text/event-stream', 'X-Accel-Buffering': 'no' });
  res.write('retry: 2500\n\n');
  const signal = () => {
    if (!res.writableNeedDrain) res.write('data: refresh\n\n');
  };
  watchers.add(signal);
  const heartbeat = setInterval(() => {
    if (!res.writableNeedDrain) res.write(': keepalive\n\n');
  }, 20000);
  const expire = setTimeout(() => res.end(), 120000);
  res.once('close', () => {
    watchers.delete(signal);
    clearInterval(heartbeat);
    clearTimeout(expire);
  });
});
queueRouter.get('/activity', (_req, res) => {
  const day = 86400000;
  const start = Math.floor(Date.now() / day) - 6;
  const counts = all<{ bucket: number; n: number }>(
    'SELECT CAST(joined_at/86400000 AS INTEGER) AS bucket,COUNT(*) AS n FROM waitlist WHERE joined_at>=? GROUP BY bucket',
    start * day,
  );
  res.json(
    Array.from({ length: 7 }, (_, i) => ({
      day: (start + i) * day,
      joined: counts.find((c) => c.bucket === start + i)?.n ?? 0,
    })),
  );
});
queueRouter.post('/name', (req, res) => {
  const { name, avatar } = z
    .strictObject({
      avatar: z.enum(avatars).optional(),
      name: z
        .string()
        .trim()
        .min(1)
        .max(80)
        .refine((s) => !s.includes('@'), 'Use a name instead of an email address.'),
    })
    .parse(req.body);
  if (!one('SELECT user_id FROM waitlist WHERE user_id=?', req.user.id))
    fail('Join the waitlist first.', 403);
  transaction(() => {
    run('UPDATE users SET name=? WHERE id=?', name, req.user.id);
    if (avatar) run('UPDATE waitlist SET avatar=? WHERE user_id=?', avatar, req.user.id);
  });
  notify();
  res.json({ name });
});
queueRouter.post('/visibility', (req, res) => {
  const { visible } = z.strictObject({ visible: z.boolean() }).parse(req.body);
  if (visible && req.user.name.includes('@'))
    fail('An email address cannot be displayed in the waitlist.');
  transaction(() => {
    // Administrators skip enrollment. Only create a roster entry on explicit opt-in.
    if (visible && !one('SELECT 1 FROM waitlist WHERE user_id=?', req.user.id)) {
      run(
        'INSERT INTO waitlist(user_id,joined_at,avatar) SELECT id,?,COALESCE(profile_avatar,?) FROM users WHERE id=?',
        Date.now(),
        'orbit',
        req.user.id,
      );
    }
    const updated = run(
      'UPDATE waitlist SET visible=? WHERE user_id=?',
      Number(visible),
      req.user.id,
    );
    if (visible && !updated.changes) fail('Could not update your waitlist profile.', 409);
    audit(req.user.id, 'profile.visibility', visible ? 'public' : 'private');
  });
  notify();
  res.json({ visible });
});
queueRouter.post('/enter', (req, res) => {
  transaction(() => {
    if (needsAccess(req.user)) fail('This account needs approval.', 403);
    const row = one('SELECT admitted_at FROM waitlist WHERE user_id=?', req.user.id);
    if (!row) fail('Join the waitlist first.', 403);
    if (!row.admitted_at) {
      run('UPDATE waitlist SET admitted_at=? WHERE user_id=?', Date.now(), req.user.id);
      audit(req.user.id, 'beta.enter', 'workspace');
    }
  });
  res.json({ ok: true });
});

export const betaAdmin = Router();
betaAdmin.post('/access', (req, res) => {
  if (req.user.role !== 'admin') fail('Administrator access required', 403);
  if (!waitingRoom()) fail('The waitlist is disabled on this server.', 409);
  const { position, approved } = z
    .strictObject({ position: z.number().int().positive(), approved: z.boolean() })
    .parse(req.body);
  transaction(() => {
    const row = one(
      "SELECT w.user_id,w.approved_at FROM waitlist w JOIN users u ON u.id=w.user_id WHERE w.position=? AND u.role<>'admin'",
      position,
    );
    if (!row) fail('Waitlist member not found.', 404);
    if (Boolean(row.approved_at) === approved) return;
    run(
      'UPDATE waitlist SET approved_at=? WHERE user_id=?',
      approved ? Date.now() : null,
      row.user_id,
    );
    audit(req.user.id, approved ? 'admin.beta.approve' : 'admin.beta.revoke', row.user_id);
  });
  notify();
  res.json({ approved });
});
queueRouter.post('/requests', (req, res) => {
  const { category, message } = z
    .strictObject({
      category: z.enum(['Privacy', 'Refund', 'Terms', 'Support']),
      message: z.string().trim().min(1).max(1500),
    })
    .parse(req.body);
  if (
    one(
      'SELECT COUNT(*) n FROM member_requests WHERE user_id=? AND resolved_at IS NULL',
      req.user.id,
    )!.n >= 5
  )
    fail('You already have five open requests.', 429);
  run(
    'INSERT INTO member_requests(user_id,category,message,created_at) VALUES(?,?,?,?)',
    req.user.id,
    category,
    message,
    Date.now(),
  );
  res.status(201).json({ ok: true });
});
betaAdmin.get('/requests', (_req, res) => {
  res
    .set('Cache-Control', 'no-store')
    .json(
      all(
        'SELECT r.id,u.name,u.email,r.category,r.message FROM member_requests r JOIN users u ON u.id=r.user_id WHERE r.resolved_at IS NULL ORDER BY r.id LIMIT 100',
      ),
    );
});
betaAdmin.post('/resolve', (req, res) => {
  const { id } = z.strictObject({ id: z.number().int().positive() }).parse(req.body);
  transaction(() => {
    if (
      !run(
        'UPDATE member_requests SET resolved_at=? WHERE id=? AND resolved_at IS NULL',
        Date.now(),
        id,
      ).changes
    )
      fail('Request not found', 404);
    audit(req.user.id, 'admin.request.resolved', String(id));
  });
  res.json({ ok: true });
});

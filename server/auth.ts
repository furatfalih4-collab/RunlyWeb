import { syncBudget, spendable } from './budget.js';
import { enroll, waitingRoom } from './waitlist.js';
import { randomBytes, scrypt as scryptCallback, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import type { Request, Response, NextFunction } from 'express';
import { one, run, id, transaction, audit } from './db.js';
import type { User } from '../shared/types.js';
const scrypt = promisify(scryptCallback);
export const localMode =
  process.env.AUTH_BACKEND !== 'supabase' && process.env.LOCAL_MODE === 'true';
if (process.env.NODE_ENV === 'production' && localMode)
  throw new Error('LOCAL_MODE must be false in production');
declare module 'express-serve-static-core' {
  interface Request {
    user: User;
    desktopSession?: string;
  }
}
export function publicUser(user: any): User {
  const { id, name, email, credits, plan } = user;
  const role = user.verified_admin ? 'member' : user.role;
  return { id, name, email, role, credits, plan };
}
export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex');
  const key = (await scrypt(password, salt, 64)) as Buffer;
  return `${salt}:${key.toString('hex')}`;
}
export async function checkPassword(password: string, hash: string) {
  const [salt, key] = hash.split(':');
  if (!salt || !key) return false;
  const value = (await scrypt(password, salt, 64)) as Buffer;
  const expected = Buffer.from(key, 'hex');
  return expected.length === value.length && timingSafeEqual(expected, value);
}
export const sessionDigest = (value: string) => createHash('sha256').update(value).digest('hex');
export function setSession(res: Response, userId: string) {
  if (one('SELECT suspended FROM users WHERE id=?', userId)?.suspended)
    throw Object.assign(new Error('Account suspended'), { status: 403 });
  enroll(userId);
  const token = randomBytes(32).toString('hex');
  run('DELETE FROM sessions WHERE expires_at<?', Date.now());
  run(
    'INSERT INTO sessions VALUES(?,?,?)',
    sessionDigest(token),
    userId,
    Date.now() + 7 * 86400000,
  );
  res.cookie('runly_session', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 7 * 86400000,
    path: '/',
  });
  return sessionDigest(token);
}
export async function logout(req: Request, res: Response) {
  const token = req.cookies.runly_session;
  const remote =
    token && process.env.AUTH_BACKEND === 'supabase'
      ? one('SELECT encrypted_tokens FROM auth_tokens WHERE session_token=?', sessionDigest(token))
      : undefined;
  if (req.cookies.runly_session)
    run('DELETE FROM sessions WHERE token=?', sessionDigest(req.cookies.runly_session));
  res.clearCookie('runly_session', { path: '/' });
  if (remote) {
    try {
      const { revokeSupabaseSession } = await import('./supabase.js');
      await revokeSupabaseSession(remote.encrypted_tokens);
    } catch {
      console.warn('Runly session cleared. Remote session revocation could not be confirmed.');
    }
  }
  res.json({ ok: true });
}
export function sessionUser(req: Request): User | null {
  if (
    process.env.NODE_ENV === 'production' &&
    waitingRoom() &&
    process.env.AUTH_BACKEND !== 'supabase'
  )
    return null;
  const token = req.cookies.runly_session;
  const digest = req.desktopSession || (token && sessionDigest(token));
  const user = digest
    ? one(
        'SELECT u.* FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.token=? AND s.expires_at>?',
        digest,
        Date.now(),
      )
    : undefined;
  if (!user || (!localMode && user.id === 'local') || user.suspended) return null;
  if (user.plan==='free' ||
    one(
      'SELECT 1 FROM budget_wallets WHERE user_id=? AND resets<=? UNION ALL SELECT 1 FROM budget_terms t WHERE user_id=? AND starts<=? AND ends>? AND NOT EXISTS (SELECT 1 FROM budget_wallets w WHERE w.user_id=t.user_id AND w.cycle IS NOT NULL) LIMIT 1',
      user.id,
      Date.now(),
      user.id,
      Date.now(),
      Date.now(),
    )
  ) {
    const w = syncBudget(user.id);
    user.plan = w.plan;
    user.credits = Math.floor(spendable(w) / 10000000);
  }
  const result = publicUser(user);
  if (
    eligibleOwner(result) &&
    one(
      'SELECT 1 FROM owner_access WHERE session_token=? AND key_version=?',
      digest,
      sessionDigest(process.env.RUNLY_ADMIN_KEY_HASH!),
    )
  )
    result.role = 'admin';
  if(req.desktopSession){
    if(result.role==='admin') result.desktopAccess=true;
    result.role='member';
  }
  return result;
}
export function openLocal(req: Request, res: Response) {
  if (
    !localMode ||
    !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress || '')
  ) {
    res.sendStatus(404);
    return;
  }
  let user = one('SELECT * FROM users WHERE id=?', 'local');
  if (!user) {
    run(
      'INSERT INTO users(id,email,name,role,credits,plan,created_at) VALUES(?,?,?,?,?,?,?)',
      'local',
      'local@runly.local',
      'Personal workspace',
      'admin',
      Number(process.env.LOCAL_CREDITS || 1000),
      'local',
      Date.now(),
    );
    user = one('SELECT * FROM users WHERE id=?', 'local');
  }
  setSession(res, 'local');
  res.json(publicUser(user));
}
export async function auth(req: Request, res: Response, next: NextFunction) {
  if (process.env.AUTH_BACKEND === 'supabase') {
    const { verifySupabaseSession } = await import('./supabase.js');
    if (!(await verifySupabaseSession(req))) {
      res.status(401).json({ error: 'Sign in to continue' });
      return;
    }
  }
  const user = sessionUser(req);
  if (!user) {
    res.status(401).json({ error: 'Sign in to continue' });
    return;
  }
  req.user = user;
  next();
}
export function access(projectId: string, userId: string, write = false) {
  const project = one(
    "SELECT p.*,CASE WHEN p.owner_id=? THEN 'owner' ELSE m.role END AS role FROM projects p LEFT JOIN members m ON m.project_id=p.id AND m.user_id=? WHERE p.id=? AND (p.owner_id=? OR m.user_id=?)",
    userId,
    userId,
    projectId,
    userId,
    userId,
  );
  if (!project) throw Object.assign(new Error('Project not found'), { status: 404 });
  if (write && !['owner', 'editor'].includes(project.role))
    throw Object.assign(new Error('This project is read-only'), { status: 403 });
  return project;
}
export function grantCredits(userId: string, amount: number, reason: string, reference: string) {
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error('Invalid credit amount');
  run('UPDATE users SET credits=credits+? WHERE id=?', amount, userId);
  run(
    'INSERT INTO ledger VALUES(?,?,?,?,?,?)',
    id(),
    userId,
    amount,
    reason,
    reference,
    Date.now(),
  );
}

export function listedOwner(email: string) {
  return (process.env.RUNLY_ADMIN_EMAILS || '')
    .split(',')
    .some((v) => v.trim().toLowerCase() === email.toLowerCase());
}
export function eligibleOwner(user: User) {
  return (
    process.env.AUTH_BACKEND === 'supabase' &&
    listedOwner(user.email) &&
    !!process.env.RUNLY_ADMIN_KEY_HASH &&
    !!one(
      'SELECT 1 FROM users WHERE id=? AND verified_admin=1 AND auth_subject IS NOT NULL',
      user.id,
    )
  );
}
export async function unlockOwner(req: Request, res: Response, key: string) {
  const old = sessionDigest(req.cookies.runly_session);
  const hash = process.env.RUNLY_ADMIN_KEY_HASH;
  if (!hash || !eligibleOwner(req.user) || !(await checkPassword(key, hash))) {
    audit(req.user.id, 'admin.unlock.denied', 'session');
    throw Object.assign(new Error('Admin access denied.'), { status: 403 });
  }
  transaction(() => {
    const stored = one('SELECT encrypted_tokens FROM auth_tokens WHERE session_token=?', old);
    if (!stored) throw Object.assign(new Error('Please sign in again.'), { status: 401 });
    const token = setSession(res, req.user.id);
    run('INSERT INTO auth_tokens VALUES(?,?)', token, stored.encrypted_tokens);
    run('INSERT INTO owner_access VALUES(?,?)', token, sessionDigest(hash));
    run('DELETE FROM sessions WHERE token=?', old);
    audit(req.user.id, 'admin.unlock', 'session');
  });
}

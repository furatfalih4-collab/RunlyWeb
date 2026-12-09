import { randomBytes, scrypt as scryptCallback, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import type { Request, Response, NextFunction } from 'express';
import { db, one, run, id } from './db.js';
import type { User } from '../shared/types.js';
const scrypt = promisify(scryptCallback);
export const localMode =
  process.env.AUTH_BACKEND !== 'supabase' && process.env.LOCAL_MODE === 'true';
if (process.env.NODE_ENV === 'production' && localMode)
  throw new Error('LOCAL_MODE must be false in production');
declare module 'express-serve-static-core' {
  interface Request {
    user: User;
  }
}
export function publicUser(user: any): User {
  const { id, name, email, role, credits, plan } = user;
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
  const token = req.cookies.runly_session;
  const user = token
    ? one(
        'SELECT u.* FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.token=? AND s.expires_at>?',
        sessionDigest(token),
        Date.now(),
      )
    : undefined;
  return user && (localMode || user.id !== 'local') && !user.suspended ? publicUser(user) : null;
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
  db.prepare('UPDATE users SET credits=credits+? WHERE id=?').run(amount, userId);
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

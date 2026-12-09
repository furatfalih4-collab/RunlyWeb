import { createClient, type Session } from '@supabase/supabase-js';
import type { Request, Response } from 'express';
import { one, run, id, transaction } from './db.js';
import { publicUser, setSession, sessionDigest } from './auth.js';
import { encrypt, decrypt } from './vault.js';
import { track } from './telemetry.js';
import { queueWelcome } from './welcome.js';
export const supabaseEnabled = () => process.env.AUTH_BACKEND === 'supabase';
const client = () => {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_ANON_KEY)
    throw new Error('Supabase authentication is not configured');
  return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
};
async function save(res: Response, session: Session) {
  const verified = await client().auth.getUser(session.access_token);
  const remote = verified.data.user;
  if (verified.error || !remote?.email_confirmed_at || !remote.email)
    throw Object.assign(new Error('Verify your email before signing in'), { status: 401 });
  // Never trust user-editable metadata for administrator privileges. Existing roles stay intact.
  let user = one('SELECT * FROM users WHERE auth_subject=?', remote.id);
  let signup = false;
  if (!user) {
    user = one('SELECT * FROM users WHERE email=?', remote.email.toLowerCase());
    if (user?.auth_subject && user.auth_subject !== remote.id)
      throw Object.assign(new Error('Account identity conflict'), { status: 409 });
    if (user) run('UPDATE users SET auth_subject=? WHERE id=?', remote.id, user.id);
    else {
      const userId = id();
      const pending = one(
        'SELECT welcome_opt_in FROM signup_intents WHERE auth_subject=?',
        remote.id,
      );
      signup = !!pending;
      const email = remote.email;
      transaction(() => {
        run(
          'INSERT INTO users(id,email,name,role,credits,auth_subject,created_at) VALUES(?,?,?,?,?,?,?)',
          userId,
          email.toLowerCase(),
          String(remote.user_metadata.name || email.split('@')[0]).slice(0, 80),
          'member',
          Number(process.env.INITIAL_CREDITS || 0),
          remote.id,
          Date.now(),
        );
        if (pending?.welcome_opt_in) queueWelcome(userId);
      });
      user = one('SELECT * FROM users WHERE id=?', userId);
    }
  }
  const digest = setSession(res, user.id);
  run(
    'INSERT INTO auth_tokens VALUES(?,?)',
    digest,
    encrypt({
      access_token: session.access_token,
      refresh_token: session.refresh_token,
      expires_at: session.expires_at,
    }),
  );
  run('DELETE FROM signup_intents WHERE auth_subject=?', remote.id);
  if (signup) track('signup_completed', user.id, { verified: true, authBackend: 'supabase' });
  return publicUser(user);
}
export async function supabaseLogin(res: Response, email: string, password: string) {
  const r = await client().auth.signInWithPassword({ email, password });
  if (r.error || !r.data.session)
    throw Object.assign(
      new Error('Email or password is incorrect, or email verification is pending'),
      { status: 401 },
    );
  return save(res, r.data.session);
}
export async function supabaseSignup(
  res: Response,
  body: { name: string; email: string; password: string; welcomeOptIn?: boolean },
) {
  const r = await client().auth.signUp({
    email: body.email,
    password: body.password,
    options: { data: { name: body.name }, emailRedirectTo: process.env.APP_ORIGIN + '/login' },
  });
  if (r.error)
    throw Object.assign(
      new Error('Account creation could not be completed. Try signing in or contact support'),
      { status: 400 },
    );
  if (r.data.user && (r.data.session || r.data.user.identities?.length)) {
    run(
      'INSERT OR IGNORE INTO signup_intents(auth_subject,welcome_opt_in,created_at) VALUES(?,?,?)',
      r.data.user.id,
      Number(!!body.welcomeOptIn),
      Date.now(),
    );
  }
  if (!r.data.session) return { verificationRequired: true };
  return save(res, r.data.session);
}
export async function revokeSupabaseSession(encrypted: string) {
  const { access_token } = decrypt<{ access_token: string }>(encrypted);
  const response = await fetch(
    process.env.SUPABASE_URL!.replace(/\/$/, '') + '/auth/v1/logout?scope=local',
    {
      method: 'POST',
      signal: AbortSignal.timeout(3000),
      headers: { apikey: process.env.SUPABASE_ANON_KEY!, Authorization: 'Bearer ' + access_token },
    },
  );
  if (!response.ok) throw Error('Remote logout failed');
}
export async function verifySupabaseSession(req: Request) {
  const token = req.cookies.runly_session;
  if (!token) return false;
  const digest = sessionDigest(token),
    stored = one(
      'SELECT t.encrypted_tokens,u.auth_subject FROM auth_tokens t JOIN sessions s ON s.token=t.session_token JOIN users u ON u.id=s.user_id WHERE t.session_token=?',
      digest,
    );
  if (!stored) return false;
  try {
    let tokens = decrypt(stored.encrypted_tokens);
    if (tokens.expires_at * 1000 < Date.now() + 60000) {
      const refreshed = await client().auth.refreshSession({ refresh_token: tokens.refresh_token });
      if (refreshed.error || !refreshed.data.session) throw new Error('Session expired');
      const session = refreshed.data.session;
      tokens = {
        access_token: session.access_token,
        refresh_token: session.refresh_token,
        expires_at: session.expires_at,
      };
      run(
        'UPDATE auth_tokens SET encrypted_tokens=? WHERE session_token=?',
        encrypt(tokens),
        digest,
      );
    }
    const verified = await client().auth.getUser(tokens.access_token);
    if (verified.error || verified.data.user?.id !== stored.auth_subject)
      throw new Error('Session invalid');
    return true;
  } catch {
    run('DELETE FROM sessions WHERE token=?', digest);
    return false;
  }
}

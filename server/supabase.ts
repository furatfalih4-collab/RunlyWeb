import { createClient, type Session } from '@supabase/supabase-js';
import type { Request, Response } from 'express';
import { audit, one, run, id, transaction } from './db.js';
import { listedOwner, publicUser, setSession, sessionDigest } from './auth.js';
import { encrypt, decrypt } from './vault.js';
import { track } from './telemetry.js';
import { policyVersion } from '../shared/access.js';
import { recordAcceptance, waitingRoom } from './waitlist.js';
import { queueWelcome } from './welcome.js';
export const supabaseEnabled = () => process.env.AUTH_BACKEND === 'supabase';
const client = () => {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_ANON_KEY)
    throw new Error('Supabase authentication is not configured');
  return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
};
export async function authSettings() {
  const r = await fetch(process.env.SUPABASE_URL!.replace(/\/$/, '') + '/auth/v1/settings', {
    headers: { apikey: process.env.SUPABASE_ANON_KEY! },
    signal: AbortSignal.timeout(5000),
  });
  if (!r.ok) throw Object.assign(new Error('Unable to verify sign-in settings.'), { status: 503 });
  return r.json();
}
// Grants are bound to a verified Supabase subject. Never upgrade a previously issued session.
function reconcileGrant(
  user: { id: string; role: string; verified_admin: number },
  grant: boolean,
) {
  if ((user.role === 'admin' && !user.verified_admin) || !!user.verified_admin === grant) return;
  transaction(() => {
    run('DELETE FROM sessions WHERE user_id=?', user.id);
    run('UPDATE users SET verified_admin=?,role=? WHERE id=?', Number(grant), 'member', user.id);
    audit(user.id, grant ? 'auth.admin.verified' : 'auth.admin.revoked', 'supabase');
  });
}
export async function save(
  res: Response,
  session: Session,
  social?: { provider: string; acceptedAt: number },
) {
  const verified = await client().auth.getUser(session.access_token);
  const remote = verified.data.user;
  if (verified.error || !remote?.email_confirmed_at || !remote.email)
    throw Object.assign(new Error('Verify your email before signing in'), { status: 401 });
  const grant = listedOwner(remote.email);
  if (grant) {
    const confirmedByProvider = remote.identities?.some(
      (i) =>
        i.provider === 'google' &&
        i.identity_data?.email_verified === true &&
        i.identity_data.email?.toLowerCase() === remote.email!.toLowerCase(),
    );
    if (
      !confirmedByProvider &&
      (!remote.confirmation_sent_at || (await authSettings()).mailer_autoconfirm !== false)
    )
      throw Object.assign(
        new Error('Confirm ownership of your email or sign in with your verified Google account.'),
        { status: 403 },
      );
  }
  let user = one('SELECT * FROM users WHERE auth_subject=?', remote.id);
  const pending = one('SELECT * FROM signup_intents WHERE auth_subject=?', remote.id);
  let signup = false;
  if (!user) {
    user = one('SELECT * FROM users WHERE email=?', remote.email.toLowerCase());
    if (user?.auth_subject && user.auth_subject !== remote.id)
      throw Object.assign(new Error('Account identity conflict'), { status: 409 });
    if (user) run('UPDATE users SET auth_subject=? WHERE id=?', remote.id, user.id);
    else {
      const userId = id();
      if (waitingRoom() && !grant && !social && pending?.policy_version !== policyVersion)
        throw Object.assign(
          new Error('Please join the waitlist and accept the current policies.'),
          { status: 403 },
        );
      signup = !!pending || !!social;
      const email = remote.email;
      transaction(() => {
        run(
          'INSERT INTO users(id,email,name,role,credits,auth_subject,created_at) VALUES(?,?,?,?,?,?,?)',
          userId,
          email.toLowerCase(),
          String(
            remote.user_metadata.name || remote.user_metadata.full_name || email.split('@')[0],
          ).slice(0, 80),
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
  if (grant && user.email.toLowerCase() !== remote.email.toLowerCase())
    throw Object.assign(new Error('Account identity conflict'), { status: 409 });
  reconcileGrant(user, grant);
  user = one('SELECT * FROM users WHERE id=?', user.id)!;
  if (social) recordAcceptance(user.id, social.provider, social.acceptedAt);
  else if (pending?.policy_version === policyVersion)
    recordAcceptance(user.id, 'email', pending.created_at);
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
  body: {
    name: string;
    email: string;
    password: string;
    welcomeOptIn?: boolean;
    acceptedPolicies?: string;
  },
) {
  if (waitingRoom() && (await authSettings()).mailer_autoconfirm !== false)
    throw Object.assign(new Error('Email verification is unavailable. Please try again later.'), {
      status: 503,
    });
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
  if (waitingRoom() && r.data.session)
    throw Object.assign(new Error('Email verification is required.'), { status: 403 });
  if (r.data.user && (r.data.session || r.data.user.identities?.length)) {
    run(
      'INSERT OR REPLACE INTO signup_intents(auth_subject,welcome_opt_in,created_at,policy_version) VALUES(?,?,?,?)',
      r.data.user.id,
      Number(!!body.welcomeOptIn),
      Date.now(),
      body.acceptedPolicies ?? null,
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
      'SELECT t.encrypted_tokens,u.auth_subject,u.id,u.email,u.verified_admin,u.role FROM auth_tokens t JOIN sessions s ON s.token=t.session_token JOIN users u ON u.id=s.user_id WHERE t.session_token=?',
      digest,
    );
  if (!stored) return false;
  try {
    let tokens = decrypt(stored.encrypted_tokens);
    if (tokens.expires_at * 1000 < Date.now() + 60000) {
      const refreshed = await client().auth.refreshSession({ refresh_token: tokens.refresh_token });
      if (
        refreshed.error &&
        (!refreshed.error.status || refreshed.error.status >= 500 || refreshed.error.status === 429)
      )
        throw refreshed.error;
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
    const identity = verified.data.user;
    if (
      verified.error &&
      (!verified.error.status || verified.error.status >= 500 || verified.error.status === 429)
    )
      throw verified.error;
    if (verified.error || !identity?.email_confirmed_at || identity.id !== stored.auth_subject)
      throw new Error('Session invalid');
    if (
      stored.verified_admin &&
      (!listedOwner(stored.email) || identity.email?.toLowerCase() !== stored.email.toLowerCase())
    ) {
      reconcileGrant(stored, false);
      return false;
    }
    return true;
  } catch (error) {
    if (error instanceof Error && !['Session invalid', 'Session expired'].includes(error.message))
      throw Object.assign(new Error('Sign-in service unavailable. Please retry.'), { status: 503 });
    run('DELETE FROM sessions WHERE token=?', digest);
    return false;
  }
}

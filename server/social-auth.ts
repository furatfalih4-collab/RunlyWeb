import { Router } from 'express';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { providers, policyVersion, type SocialProvider } from '../shared/access.js';
import { supabaseEnabled, save, authSettings } from './supabase.js';
import { policy, fail } from './policy.js';
import { encrypt, decrypt, vaultReady } from './vault.js';

export const socialAuth = Router();
const path = '/api/auth/social/callback';
const cookie = 'runly_signin';
const lifetime = 10 * 60 * 1000;
const options = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  path,
};
type Grant = {
  provider: SocialProvider;
  storage: Record<string, string>;
  acceptedAt: number;
  version: string;
};
async function enabled(): Promise<SocialProvider[]> {
  if (
    !supabaseEnabled() ||
    !process.env.SUPABASE_URL ||
    !process.env.SUPABASE_ANON_KEY ||
    !process.env.APP_ORIGIN ||
    !vaultReady() ||
    !policy().registration ||
    policy().maintenance
  )
    return [];
  const { external } = await authSettings();
  return (Object.keys(providers) as SocialProvider[]).filter((name) => external?.[name] === true);
}
// A single PKCE verifier is kept in the encrypted, browser-bound callback cookie.
// The redirect can only return to Runly and the provider never gets a Runly session token.
function pkce(grant: Grant) {
  return createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_ANON_KEY!, {
    auth: {
      flowType: 'pkce',
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: true,
      storage: {
        getItem(key) {
          return grant.storage[key] ?? null;
        },
        setItem(key, value) {
          if (key.endsWith('-code-verifier')) grant.storage[key] = value;
        },
        removeItem(key) {
          delete grant.storage[key];
        },
      },
    },
  });
}
socialAuth.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
socialAuth.get('/', async (_req, res) => {
  try {
    res.json({ providers: await enabled() });
  } catch {
    res
      .status(503)
      .json({ error: 'Other sign-in methods are unavailable. Use email or try again.' });
  }
});
socialAuth.post('/', async (req, res) => {
  const body = z
    .strictObject({
      provider: z.enum(['google', 'apple', 'github']),
      acceptedPolicies: z.literal(policyVersion),
    })
    .parse(req.body);
  if (!(await enabled()).includes(body.provider)) fail('That sign-in method is unavailable.', 503);
  const grant: Grant = {
    provider: body.provider,
    version: body.acceptedPolicies,
    acceptedAt: Date.now(),
    storage: {},
  };
  const { data, error } = await pkce(grant).auth.signInWithOAuth({
    provider: body.provider,
    options: { skipBrowserRedirect: true, redirectTo: new URL(path, process.env.APP_ORIGIN).href },
  });
  if (error || !data.url || !Object.keys(grant.storage).length)
    fail('Could not start sign-in. Try again.', 502);
  res.cookie(cookie, encrypt(grant), { ...options, maxAge: lifetime });
  res.json({ url: data.url });
});
socialAuth.get('/callback', async (req, res) => {
  res.clearCookie(cookie, options);
  try {
    const grant = decrypt<Grant>(req.cookies[cookie]);
    const code = z.string().min(1).max(2048).parse(req.query.code);
    if (
      !supabaseEnabled() ||
      !policy().registration ||
      policy().maintenance ||
      grant.version !== policyVersion ||
      Date.now() - grant.acceptedAt > lifetime ||
      !Object.keys(grant.storage).length
    )
      throw Error('Expired');
    const { data, error } = await pkce(grant).auth.exchangeCodeForSession(code);
    if (error || !data.session) throw Error('Invalid code');
    await save(res, data.session, grant);
    res.redirect(303, '/');
  } catch {
    res.redirect(303, '/login?signin=retry');
  }
});

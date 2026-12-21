import { routineRouter, createDueDrafts } from './routines.js';
import { verifySoul } from './generation.js';
import { fail } from './policy.js';
import { reserve, settle, recordCost } from './budget.js';
import { postCost } from './costs.js';
import { Router } from 'express';
import { randomBytes, createHash } from 'node:crypto';
import { z } from 'zod';
import { all, one, run, id, audit, transaction } from './db.js';
import { encrypt, decrypt, vaultReady } from './vault.js';
type Provider = {
  id: string;
  name: string;
  authorize: string;
  token: string;
  scopes: string[];
  note: string;
  profile: string;
};
const meta = () => {
  const version = process.env.META_GRAPH_VERSION;
  if (!version || !/^v\d+\.\d+$/.test(version))
    throw Object.assign(new Error('This connection is unavailable'), { status: 503 });
  return version;
};
export const socialProviders: Provider[] = [
  {
    id: 'instagram',
    name: 'Instagram',
    authorize: 'https://www.instagram.com/oauth/authorize',
    token: 'https://api.instagram.com/oauth/access_token',
    scopes: ['instagram_business_basic', 'instagram_business_content_publish'],
    note: 'Business and creator accounts. Image publishing requires a public media URL.',
    profile: 'https://graph.instagram.com/me?fields=id,username',
  },
  {
    id: 'facebook',
    name: 'Facebook',
    authorize: 'https://www.facebook.com/dialog/oauth',
    token: 'https://graph.facebook.com/oauth/access_token',
    scopes: ['pages_show_list', 'pages_read_engagement', 'pages_manage_posts'],
    note: 'Connect a Facebook Page you manage. Personal profile publishing is not supported.',
    profile: 'https://graph.facebook.com/me/accounts?fields=id,name,access_token',
  },
  {
    id: 'x',
    name: 'X',
    authorize: 'https://x.com/i/oauth2/authorize',
    token: 'https://api.x.com/2/oauth2/token',
    scopes: ['tweet.read', 'users.read', 'tweet.write', 'offline.access'],
    note: 'Text posts, subject to the permissions and access tier of the connected account.',
    profile: 'https://api.x.com/2/users/me',
  },
  {
    id: 'linkedin',
    name: 'LinkedIn',
    authorize: 'https://www.linkedin.com/oauth/v2/authorization',
    token: 'https://www.linkedin.com/oauth/v2/accessToken',
    scopes: ['openid', 'profile', 'w_member_social'],
    note: 'Member posts. Your application must have the required LinkedIn products approved.',
    profile: 'https://api.linkedin.com/v2/userinfo',
  },
  {
    id: 'drive',
    name: 'Google Drive',
    authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
    token: 'https://oauth2.googleapis.com/token',
    scopes: ['openid', 'profile', 'https://www.googleapis.com/auth/drive.file'],
    note: 'Save images and videos. Access is limited to files shared with or created by Runly.',
    profile: 'https://openidconnect.googleapis.com/v1/userinfo',
  },
  {
    id: 'youtube',
    name: 'YouTube',
    authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
    token: 'https://oauth2.googleapis.com/token',
    scopes: [
      'https://www.googleapis.com/auth/youtube.readonly',
      'https://www.googleapis.com/auth/youtube.upload',
    ],
    note: 'Connect a channel and review private video uploads before sending.',
    profile: 'https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true',
  },
];
function credentials(p: Provider) {
  const prefix = p.id.toUpperCase();
  return {
    clientId: process.env[prefix + '_CLIENT_ID'],
    secret: process.env[prefix + '_CLIENT_SECRET'],
  };
}
function ready(p: Provider) {
  const c = credentials(p);
  return !!(
    c.clientId &&
    c.secret &&
    process.env.APP_ORIGIN &&
    vaultReady() &&
    (!['facebook', 'instagram'].includes(p.id) || process.env.META_GRAPH_VERSION) &&
    (p.id !== 'linkedin' || process.env.LINKEDIN_API_VERSION)
  );
}
const callback = (p: Provider) => process.env.APP_ORIGIN + '/api/connections/' + p.id + '/callback';
async function jsonRequest(url: string, init: RequestInit = {}) {
  const r = await fetch(url, { ...init, signal: AbortSignal.timeout(30000) });
  const body = (await r.json()) as any;
  if (!r.ok || body.error)
    throw Object.assign(
      new Error(
        'The account service rejected this request. Check permissions or reconnect your account',
      ),
      { status: 502 },
    );
  return body;
}
export async function beginConnection(userId: string, providerId: string) {
  const p = socialProviders.find((p) => p.id === providerId);
  if (!p) throw Object.assign(new Error('Connection not found'), { status: 404 });
  if (!ready(p))
    throw Object.assign(new Error('This connection is not available on this Runly instance yet'), {
      status: 503,
    });
  const state = randomBytes(32).toString('hex'),
    verifier = randomBytes(48).toString('base64url');
  run('DELETE FROM oauth_states WHERE expires_at<?', Date.now());
  run(
    'INSERT INTO oauth_states VALUES(?,?,?,?,?)',
    state,
    userId,
    p.id,
    verifier,
    Date.now() + 600000,
  );
  const url = new URL(
    p.id === 'facebook' ? `https://www.facebook.com/${meta()}/dialog/oauth` : p.authorize,
  );
  url.search = new URLSearchParams({
    client_id: credentials(p).clientId!,
    redirect_uri: callback(p),
    response_type: 'code',
    state,
    scope: p.scopes.join(p.id === 'instagram' || p.id === 'facebook' ? ',' : ' '),
    ...(['x', 'youtube', 'drive'].includes(p.id)
      ? {
          code_challenge: createHash('sha256').update(verifier).digest('base64url'),
          code_challenge_method: 'S256',
        }
      : {}),
    ...(['youtube', 'drive'].includes(p.id) ? { access_type: 'offline', prompt: 'consent' } : {}),
  }).toString();
  return url.toString();
}
export async function finishConnection(
  userId: string,
  providerId: string,
  state: string,
  code: string,
) {
  const stored = one(
    'SELECT * FROM oauth_states WHERE state=? AND user_id=? AND provider=? AND expires_at>?',
    state,
    userId,
    providerId,
    Date.now(),
  );
  if (!stored)
    throw Object.assign(new Error('This connection request expired. Please try again'), {
      status: 400,
    });
  run('DELETE FROM oauth_states WHERE state=?', state);
  const p = socialProviders.find((p) => p.id === providerId)!;
  if (!p || !ready(p)) throw Object.assign(new Error('Connection unavailable'), { status: 503 });
  const c = credentials(p);
  const values = {
    client_id: c.clientId!,
    client_secret: c.secret!,
    grant_type: 'authorization_code',
    code,
    redirect_uri: callback(p),
    ...(['x', 'youtube', 'drive'].includes(p.id) ? { code_verifier: stored.verifier } : {}),
  };
  let tokens = await jsonRequest(p.token, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      ...(p.id === 'x'
        ? { Authorization: 'Basic ' + Buffer.from(c.clientId + ':' + c.secret).toString('base64') }
        : {}),
    },
    body: new URLSearchParams(values),
  });
  if (p.id === 'instagram') {
    const url = new URL('https://graph.instagram.com/access_token');
    url.search = new URLSearchParams({
      grant_type: 'ig_exchange_token',
      client_secret: c.secret!,
      access_token: tokens.access_token,
    }).toString();
    tokens = { ...tokens, ...(await jsonRequest(url.toString())) };
  }
  if (
    ['youtube', 'drive'].includes(p.id) &&
    (!tokens.refresh_token || !String(tokens.scope).split(' ').includes(p.scopes.at(-1)!))
  )
    fail('Grant file or upload permission and reconnect.', 403);
  const profile = await jsonRequest(p.profile, {
    headers: { Authorization: 'Bearer ' + tokens.access_token },
  });
  let accounts: any[];
  if (p.id === 'facebook')
    accounts = (profile.data || []).map((a: any) => ({
      id: a.id,
      name: a.name,
      access_token: a.access_token,
    }));
  else if (p.id === 'youtube')
    accounts = (profile.items || [])
      .slice(0, 1)
      .map((a: any) => ({ id: a.id, name: a.snippet.title }));
  else {
    const a = profile.data || profile;
    accounts = [{ id: a.id || a.sub, name: a.username || a.name || a.sub }];
  }
  if (!accounts.length)
    throw Object.assign(
      new Error('No supported account was returned. Check the account type and permissions'),
      { status: 400 },
    );
  for (const a of accounts) {
    if (!a.id) throw new Error('Account identity missing');
    const now = Date.now();
    run(
      `INSERT INTO connections VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id,provider,account_id) DO UPDATE SET account_name=excluded.account_name,scopes=excluded.scopes,encrypted_tokens=excluded.encrypted_tokens,expires_at=excluded.expires_at,status='connected',updated_at=excluded.updated_at`,
      id(),
      userId,
      p.id,
      String(a.id),
      a.name || String(a.id),
      tokens.scope || 'Permissions not reported by provider',
      encrypt({ ...tokens, ...(a.access_token ? { access_token: a.access_token } : {}) }),
      tokens.expires_in ? now + tokens.expires_in * 1000 : null,
      'connected',
      now,
      now,
    );
  }
  audit(userId, 'account.connect', p.id);
}
export async function accountToken(account: any) {
  let tokens = decrypt(account.encrypted_tokens);
  if (account.expires_at && account.expires_at < Date.now() + 60000) {
    const p = socialProviders.find((p) => p.id === account.provider)!;
    try {
      if (p.id === 'instagram') {
        const url = new URL('https://graph.instagram.com/refresh_access_token');
        url.search = new URLSearchParams({
          grant_type: 'ig_refresh_token',
          access_token: tokens.access_token,
        }).toString();
        tokens = { ...tokens, ...(await jsonRequest(url.toString())) };
      } else {
        if (!tokens.refresh_token) throw new Error('Reconnect required');
        const c = credentials(p);
        tokens = {
          ...tokens,
          ...(await jsonRequest(p.token, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/x-www-form-urlencoded',
              ...(p.id === 'x'
                ? {
                    Authorization:
                      'Basic ' + Buffer.from(c.clientId + ':' + c.secret).toString('base64'),
                  }
                : {}),
            },
            body: new URLSearchParams({
              grant_type: 'refresh_token',
              refresh_token: tokens.refresh_token,
              client_id: c.clientId!,
              client_secret: c.secret!,
            }),
          })),
        };
      }
      run(
        'UPDATE connections SET encrypted_tokens=?,expires_at=?,status=?,updated_at=? WHERE id=?',
        encrypt(tokens),
        Date.now() + (tokens.expires_in || 3600) * 1000,
        'connected',
        Date.now(),
        account.id,
      );
    } catch {
      run('UPDATE connections SET status=? WHERE id=?', 'reconnect', account.id);
      throw Object.assign(new Error('Reconnect this account to continue'), { status: 409 });
    }
  }
  return tokens.access_token as string;
}
export async function publishPost(post: any) {
  const a = one(
    'SELECT * FROM connections WHERE id=? AND user_id=?',
    post.connection_id,
    post.user_id,
  );
  if (!a) throw new Error('Connected account not found');
  const ref = 'publish:' + post.id;
  const price = postCost(a.provider);
  transaction(() => reserve(post.user_id, ref, 'publish', price));
  try {
    const remoteId = await sendToProvider(post, a);
    transaction(() => {
      recordCost(ref, a.provider, 'Publish post', price, 'confirmed post rate');
      settle(ref);
      run(
        'UPDATE social_posts SET status=?,remote_id=?,published_at=?,updated_at=? WHERE id=?',
        'published',
        remoteId,
        Date.now(),
        Date.now(),
        post.id,
      );
    });
  } catch (error) {
    transaction(() => {
      recordCost(ref, a.provider, 'Publish post', null, 'confirmation missing');
      settle(ref);
    });
    throw error;
  }
}
async function sendToProvider(post: any, a: any) {
  const token = await accountToken(a);
  let result: any;
  if (a.provider === 'x')
    result = await jsonRequest('https://api.x.com/2/tweets', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: post.content }),
    });
  else if (a.provider === 'linkedin') {
    result = await fetch('https://api.linkedin.com/rest/posts', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json',
        'LinkedIn-Version': process.env.LINKEDIN_API_VERSION!,
        'X-Restli-Protocol-Version': '2.0.0',
      },
      body: JSON.stringify({
        author: 'urn:li:person:' + a.account_id,
        commentary: post.content,
        visibility: 'PUBLIC',
        distribution: {
          feedDistribution: 'MAIN_FEED',
          targetEntities: [],
          thirdPartyDistributionChannels: [],
        },
        lifecycleState: 'PUBLISHED',
        isReshareDisabledByAuthor: false,
      }),
      signal: AbortSignal.timeout(30000),
    });
    if (!result.ok) throw new Error('LinkedIn rejected the post');
    result = { id: result.headers.get('x-restli-id') };
  } else if (a.provider === 'facebook')
    result = await jsonRequest(
      `https://graph.facebook.com/${meta()}/${encodeURIComponent(a.account_id)}/feed`,
      {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + token,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({ message: post.content }),
      },
    );
  else if (a.provider === 'instagram') {
    if (!post.media_url) throw new Error('Instagram requires a public image URL');
    const base = `https://graph.instagram.com/${meta()}/${encodeURIComponent(a.account_id)}`;
    const container = await jsonRequest(base + '/media', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({ image_url: post.media_url, caption: post.content }),
    });
    result = await jsonRequest(base + '/media_publish', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({ creation_id: container.id }),
    });
  } else throw new Error('This account does not support publishing in Runly');
  const remoteId = result.data?.id || result.id;
  if (!remoteId)
    throw new Error('The service did not confirm a post ID; review the account before retrying');
  return remoteId;
}
function publishError(postId: string, error: unknown) {
  const blocked = !one('SELECT 1 FROM budget_runs WHERE ref=?', 'publish:' + postId);
  run(
    'UPDATE social_posts SET status=?,error=?,updated_at=? WHERE id=?',
    blocked ? 'failed' : 'review',
    blocked && error instanceof Error
      ? error.message
      : 'Publishing was not confirmed. Review your account before retrying',
    Date.now(),
    postId,
  );
}
export const connectionRouter = Router();
connectionRouter.use(routineRouter);
connectionRouter.get('/connections', (req, res) =>
  res.json({
    providers: [
      ...socialProviders.map((p) => ({
        id: p.id,
        name: p.name,
        note: p.note,
        available: ready(p),
        scopes: p.scopes,
        publishing: !['youtube', 'drive'].includes(p.id),
      })),
      {
        id: 'higgsfield',
        name: 'Higgsfield',
        note: 'Create Soul Standard images with your own Higgsfield balance.',
        available: vaultReady(),
        scopes: ['Soul Standard'],
        publishing: false,
      },
    ],
    accounts: all(
      'SELECT id,provider,account_id,account_name,scopes,expires_at,status,created_at FROM connections WHERE user_id=?',
      req.user.id,
    ),
    posts: all(
      'SELECT * FROM social_posts WHERE user_id=? ORDER BY created_at DESC LIMIT 100',
      req.user.id,
    ),
  }),
);
connectionRouter.post('/connections/higgsfield/link', async (req, res) => {
  if (!vaultReady()) fail('Connections are not configured', 503);
  const { credential } = z
    .object({
      credential: z
        .string()
        .trim()
        .max(1024)
        .regex(/^[a-zA-Z0-9_.-]+:[a-zA-Z0-9_.-]+$/),
    })
    .parse(req.body);
  try {
    await verifySoul(credential);
  } catch {
    fail('Check your Higgsfield credential and try again.', 400);
  }
  const now = Date.now();
  run(
    "INSERT INTO connections VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id,provider,account_id) DO UPDATE SET encrypted_tokens=excluded.encrypted_tokens,status='connected',updated_at=excluded.updated_at",
    id(),
    req.user.id,
    'higgsfield',
    req.user.id,
    'Personal Higgsfield',
    'Soul Standard',
    encrypt({ credential }),
    null,
    'connected',
    now,
    now,
  );
  audit(req.user.id, 'account.connect', 'higgsfield');
  res.json({ ok: true });
});
connectionRouter.post('/connections/:provider/authorize', async (req, res) =>
  res.json({ url: await beginConnection(req.user.id, String(req.params.provider)) }),
);
connectionRouter.get('/connections/:provider/callback', async (req, res) => {
  try {
    if (req.query.error) throw new Error('Permission was declined');
    await finishConnection(
      req.user.id,
      String(req.params.provider),
      z.string().parse(req.query.state),
      z.string().parse(req.query.code),
    );
    res.redirect('/account?connection=complete');
  } catch {
    res.redirect('/account?connection=failed');
  }
});
connectionRouter.delete('/connections/:id', async (req, res) => {
  const a = one(
    'SELECT * FROM connections WHERE id=? AND user_id=?',
    String(req.params.id),
    req.user.id,
  );
  if (!a) throw Object.assign(new Error('Account not found'), { status: 404 });
  run(
    'UPDATE social_posts SET status=?,error=? WHERE connection_id=? AND status=?',
    'draft',
    'Account disconnected',
    a.id,
    'scheduled',
  );
  run('DELETE FROM connections WHERE id=?', a.id);
  audit(req.user.id, 'account.disconnect', a.id);
  res.json({
    ok: true,
    message: 'Disconnected from Runly. You can also revoke access in your social account settings.',
  });
});
connectionRouter.post(['/content', '/content/:id'], async (req, res) => {
  const b = z
    .object({
      content: z.string().trim().min(1).max(10000),
      connectionId: z.string().uuid().optional(),
      mediaUrl: z.url().startsWith('https://').optional(),
      scheduledAt: z
        .number()
        .int()
        .min(Date.now() + 60000)
        .max(Date.now() + 90 * 86400000)
        .optional(),
    })
    .parse(req.body);
  if (
    b.connectionId &&
    !one(
      "SELECT 1 FROM connections WHERE id=? AND user_id=? AND provider IN ('instagram','linkedin','x','facebook') AND status='connected'",
      b.connectionId,
      req.user.id,
    )
  )
    throw Object.assign(new Error('Publishing account not found'), { status: 404 });
  if (b.scheduledAt && !b.connectionId)
    throw Object.assign(new Error('Choose an account before scheduling'), { status: 400 });
  const now = Date.now();
  const editId = req.params.id;
  if (editId) {
    const result = run(
      "UPDATE social_posts SET connection_id=?,content=?,media_url=?,status=?,scheduled_at=?,updated_at=? WHERE id=? AND user_id=? AND status='draft'",
      b.connectionId || null,
      b.content,
      b.mediaUrl || null,
      b.scheduledAt ? 'scheduled' : 'draft',
      b.scheduledAt || null,
      now,
      String(editId),
      req.user.id,
    );
    if (!result.changes)
      throw Object.assign(new Error('Draft no longer available'), { status: 404 });
    return res.json({ id: editId });
  }
  const postId = id();
  run(
    'INSERT INTO social_posts(id,user_id,connection_id,content,media_url,status,scheduled_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)',
    postId,
    req.user.id,
    b.connectionId || null,
    b.content,
    b.mediaUrl || null,
    b.scheduledAt ? 'scheduled' : 'draft',
    b.scheduledAt || null,
    now,
    now,
  );
  res.status(201).json({ id: postId });
});
connectionRouter.post('/content/:id/publish', async (req, res) => {
  const p = one(
    'SELECT * FROM social_posts WHERE id=? AND user_id=?',
    String(req.params.id),
    req.user.id,
  );
  if (!p) throw Object.assign(new Error('Draft not found'), { status: 404 });
  if (!['draft', 'failed'].includes(p.status))
    throw Object.assign(new Error('This post cannot be submitted again'), { status: 409 });
  if (
    !run(
      "UPDATE social_posts SET status='publishing',error=NULL,updated_at=? WHERE id=? AND status IN ('draft','failed')",
      Date.now(),
      p.id,
    ).changes
  )
    throw Object.assign(new Error('This post is already being published'), { status: 409 });
  try {
    await publishPost(p);
    res.json({ ok: true });
  } catch (error) {
    publishError(p.id, error);
    throw error;
  }
});
connectionRouter.delete('/content/:id', (req, res) => {
  const p = one(
    'SELECT * FROM social_posts WHERE id=? AND user_id=?',
    String(req.params.id),
    req.user.id,
  );
  if (!p) throw Object.assign(new Error('Draft not found'), { status: 404 });
  if (p.status === 'publishing')
    throw Object.assign(new Error('Publishing is in progress'), { status: 409 });
  run('DELETE FROM social_posts WHERE id=?', p.id);
  res.json({ ok: true });
});
export function startContentWorker() {
  transaction(() => {
    for (const row of all("SELECT id FROM social_posts WHERE status='publishing'")) {
      const ref = 'publish:' + row.id;
      if (one('SELECT 1 FROM budget_runs WHERE ref=? AND charged IS NULL', ref)) {
        recordCost(ref, 'integration', 'Publish post', null, 'interrupted');
        settle(ref);
      }
      run(
        "UPDATE social_posts SET status='review',error=? WHERE id=?",
        'Interrupted. Review your account before retrying',
        row.id,
      );
    }
  });
  let busy = false;
  const timer = setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      try {
        createDueDrafts();
      } catch {
        console.error('Recurring drafts could not run. Retrying next cycle.');
      }
      for (const p of all(
        "SELECT * FROM social_posts WHERE status='scheduled' AND scheduled_at<=? LIMIT 10",
        Date.now(),
      )) {
        if (
          !run(
            "UPDATE social_posts SET status='publishing' WHERE id=? AND status='scheduled'",
            p.id,
          ).changes
        )
          continue;
        try {
          await publishPost(p);
        } catch (error) {
          publishError(p.id, error);
        }
      }
    } finally {
      busy = false;
    }
  }, 15000);
  timer.unref();
  return () => clearInterval(timer);
}

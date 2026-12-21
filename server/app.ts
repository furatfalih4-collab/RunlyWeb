import { attachDevice, enforceSurface, linkCode, redeem, desktopProxy } from './devices.js';
import { filmDrive, localEditor } from './filmDrive.js';
import { editorRouter } from './editor.js';
import { transferRouter } from './transfers.js';
import { statement } from './budget.js';
import { knownPage } from '../shared/routes.js';
import { avatars } from '../shared/avatars.js';
import { eligibleOwner, unlockOwner } from './auth.js';
import { socialAuth } from './social-auth.js';
import { policyVersion, preferenceCookie } from '../shared/access.js';
import {
  queueSnapshot,
  recordAcceptance,
  waitingRoom,
  enroll,
  needsAccess,
  queueRouter,
  betaAdmin,
} from './waitlist.js';
import { policy, fail } from './policy.js';
import { management } from './management.js';
import { filesFor } from './files.js';
import express, { type Request, type Response, type NextFunction } from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { z, ZodError } from 'zod';
import { demoEditions, demoHeadlineLimit, renderDemoPage } from '../shared/fieldwork.js';
import { resolve, join } from 'node:path';
import { existsSync } from 'node:fs';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { all, one, run, id, transaction, safePath, audit, databaseSql } from './db.js';
import {
  auth,
  localMode,
  publicUser,
  hashPassword,
  checkPassword,
  setSession,
  logout,
  openLocal,
  access,
  grantCredits,
  sessionUser,
} from './auth.js';
import { providerStatuses, modelCatalog, verifiedModelBilling, plans, operationCredits } from './registry.js';
import { enqueue, cancelJob, mediaPath } from './jobs.js';
import { templates } from './templates.js';
import { approvedSkills, toolRegistry } from './agent.js';
import { subscriptions, intervals, rate } from '../shared/subscriptions.js';
import { adRewardWebhook, sponsorAvailable, sponsorOrigins, sponsorPlacement } from './adRewards.js';
import { webhook, stripeClient, stripePrice } from './billing.js';
import { publications } from './publications.js';
import { chatAccess, chatRouter, defaultChat } from './chats.js';
import { pluginRouter } from './plugins.js';
import { connectionRouter } from './connections.js';
import {
  supabaseEnabled,
  supabaseLogin,
  resendConfirmation,
  supabaseSignup,
  verifySupabaseSession,
} from './supabase.js';
import { analyticsContext, track, operations, captureError } from './telemetry.js';
import { welcomeEnabled } from './welcome.js';
import { feedbackRouter } from './feedback.js';
import { projectKnowledgeRouter } from './project-knowledge.js';
import { projectIcons } from '../shared/types.js';
const telemetryOrigins = () =>
  [process.env.POSTHOG_HOST || 'https://us.i.posthog.com', process.env.SENTRY_PUBLIC_DSN]
    .filter(Boolean)
    .flatMap((value) => {
      try {
        return [new URL(value!).origin];
      } catch {
        return [];
      }
    });
export const app = express();
if (localMode && process.env.RUNLY_DESKTOP_KEY) {
  const desktopKey = process.env.RUNLY_DESKTOP_KEY;
  app.use((req, res, next) => {
    if (
      req.get('X-Runly-Desktop') !== desktopKey ||
      req.get('host') !== '127.0.0.1:' + process.env.PORT
    ) {
      res.sendStatus(403);
      return;
    }
    delete req.headers['x-runly-desktop'];
    next();
  });
}
app.use((req, res, next) => {
  res.set('X-Request-ID', id());
  next();
});
app.disable('x-powered-by');
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        fontSrc: ["'self'"],
        imgSrc: ["'self'", 'data:', 'blob:', 'https://images.pexels.com'],
        mediaSrc: ["'self'", 'blob:'],
        frameSrc: ["'self'", 'blob:', ...sponsorOrigins()],
        connectSrc: ["'self'", ...telemetryOrigins()],
        upgradeInsecureRequests: process.env.NODE_ENV === 'production' ? [] : null,
      },
    },
    crossOriginEmbedderPolicy: false,
  }),
);
app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: 'runly' }));
if (localMode && process.env.RUNLY_DESKTOP_KEY) app.use('/api', desktopProxy());
app.post('/api/billing/webhook', express.raw({ type: 'application/json', limit: '1mb' }), webhook);
app.post('/api/rewards/ad', express.raw({ type:'application/json',limit:'8kb'}), adRewardWebhook);
app.use(express.json({ limit: '3mb' }));
app.use(cookieParser());
app.use('/api', (req, _res, next) =>
  analyticsContext.run(req.cookies[preferenceCookie] === 'optional', next),
);
app.use(
  '/api',
  rateLimit({
    windowMs: 60000,
    limit: 240,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many requests. Wait a minute and try again.' },
  }),
);
app.use('/api', (req, res, next) => {
  if (localMode && !['127.0.0.1', 'localhost', '[::1]'].includes(req.hostname)) {
    res.status(403).json({ error: 'Local workspace requires a loopback hostname' });
    return;
  }
  const origin = req.headers.origin;
  const allowed = new Set([
    process.env.APP_ORIGIN || 'http://localhost:5173',
    ...(localMode && process.env.PORT
      ? ['http://localhost:' + process.env.PORT, 'http://127.0.0.1:' + process.env.PORT]
      : []),
    ...(process.env.NODE_ENV !== 'production'
      ? ['http://127.0.0.1:5173', 'http://localhost:3001', 'http://127.0.0.1:3001']
      : []),
  ]);
  if (origin && !allowed.has(origin)) {
    res.status(403).json({ error: 'This request came from an untrusted origin' });
    return;
  }
  const jsonBody =
    req.is('application/json') ||
    (req.method === 'POST' &&
      (/^\/editor\/(export|pauses|scenes|beats)$/.test(req.path) || req.path === '/film-drive') &&
      req.is('application/octet-stream'));
  const bodylessDelete = req.method === 'DELETE' && req.is('application/json') === null;
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !jsonBody && !bodylessDelete) {
    res.status(415).json({ error: 'Use application/json' });
    return;
  }
  if (
    req.headers['sec-fetch-site'] === 'cross-site' &&
    !['GET', 'HEAD', 'OPTIONS'].includes(req.method)
  ) {
    res.status(403).json({ error: 'Cross-site requests are not allowed' });
    return;
  }
  next();
});
// Pairing is independently throttled so it cannot exhaust the browser sign-in allowance.
const pairingLimit = rateLimit({
  windowMs: 15 * 60000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many pairing attempts. Try again in 15 minutes.' },
});
const authLimit = rateLimit({
  windowMs: 15 * 60000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many sign-in attempts. Try again in 15 minutes.' },
});
const email = z
  .string()
  .trim()
  .max(254)
  .pipe(z.email())
  .transform((v) => v.toLowerCase().trim());
app.post('/api/desktop/redeem', pairingLimit, redeem);
app.post('/api/desktop/claim', rateLimit({windowMs:60000,limit:120,legacyHeaders:false}),redeem);
app.use('/api', attachDevice);
app.post('/api/auth/social', authLimit);
app.get('/api/auth/social/callback', authLimit);
app.use('/api/auth/social', socialAuth);
app.post('/api/auth/register', authLimit, async (req, res) => {
  if (waitingRoom() && process.env.NODE_ENV === 'production' && !supabaseEnabled())
    fail('Sign-up requires Supabase authentication.', 503);
  if (!policy().registration || policy().maintenance) fail('Registration is paused', 403);
  const body = z
    .object({
      name: z.string().trim().min(1).max(80),
      email,
      password: z.string().min(12).max(128),
      acceptedPolicies: waitingRoom()
        ? z.literal(policyVersion)
        : z.literal(policyVersion).optional(),
      welcomeOptIn: z.boolean().optional(),
    })
    .parse(req.body);
  const attemptId = 'signup:' + String(res.getHeader('X-Request-ID'));
  const authBackend = supabaseEnabled() ? 'supabase' : 'local';
  track('signup_submitted', attemptId, { authBackend });
  if (supabaseEnabled()) {
    try {
      const result = await supabaseSignup(res, body);
      if ('verificationRequired' in result)
        track('signup_verification_required', attemptId, { authBackend });
      res.status(201).set('Cache-Control', 'no-store').json(result);
    } catch (error) {
      track('signup_rejected', attemptId, { authBackend });
      throw error;
    }
    return;
  }
  if (one('SELECT id FROM users WHERE email=?', body.email)) {
    track('signup_rejected', attemptId, { authBackend });
    throw Object.assign(new Error('An account with this email already exists'), { status: 409 });
  }
  const userId = id();
  const password = await hashPassword(body.password);
  run(
    'INSERT INTO users(id,email,name,password,role,credits,created_at) VALUES(?,?,?,?,?,?,?)',
    userId,
    body.email,
    body.name,
    password,
    'member',
    Number(process.env.INITIAL_CREDITS || 0),
    Date.now(),
  );
  if (body.acceptedPolicies) recordAcceptance(userId, 'email');
  setSession(res, userId);
  track('signup_completed', userId, { verified: false, authBackend });
  res.status(201).json(publicUser(one('SELECT * FROM users WHERE id=?', userId)));
});
app.post(
  '/api/auth/resend',
  rateLimit({
    windowMs: 15 * 60000,
    limit: 5,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Please wait before requesting another email.' },
  }),
  async (req, res) => {
    if (!supabaseEnabled() || !policy().registration || policy().maintenance)
      fail('Verification is unavailable.', 503);
    const { token } = z.strictObject({ token: z.string().min(1).max(1500) }).parse(req.body);
    await resendConfirmation(token);
    res.set('Cache-Control', 'no-store').json({ ok: true });
  },
);
app.post('/api/auth/login', authLimit, async (req, res) => {
  if (waitingRoom() && process.env.NODE_ENV === 'production' && !supabaseEnabled())
    fail('Sign-in requires Supabase authentication.', 503);
  const body = z
    .object({
      email,
      password: z.string().max(128),
      acceptedPolicies: z.literal(policyVersion).optional(),
    })
    .parse(req.body);
  if (supabaseEnabled()) {
    const result = await supabaseLogin(
      res,
      body.email,
      body.password,
      body.acceptedPolicies === policyVersion,
    );
    res
      .status('verificationRequired' in result ? 202 : 200)
      .set('Cache-Control', 'no-store')
      .json(result);
    return;
  }
  const user = one('SELECT * FROM users WHERE email=?', body.email);
  const valid = await checkPassword(
    body.password,
    user?.password || '00000000000000000000000000000000:' + '00'.repeat(64),
  );
  if (!user || !valid)
    throw Object.assign(new Error('Email or password is incorrect'), { status: 401 });
  setSession(res, user.id);
  res.json(publicUser(user));
});
app.post('/api/auth/local', authLimit, openLocal);
app.post('/api/auth/logout', logout);
app.get('/api/session', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  if (supabaseEnabled() && !(await verifySupabaseSession(req))) {
    res.json({ user: null, localMode: false, waitlist: waitingRoom() });
    return;
  }
  const user = sessionUser(req);
  if (user && waitingRoom() && user.role !== 'admin' && !user.desktopAccess) enroll(user.id);
  if (user)
    user.avatar =
      one(
        'SELECT COALESCE(w.avatar,u.profile_avatar) AS avatar FROM users u LEFT JOIN waitlist w ON w.user_id=u.id WHERE u.id=?',
        user.id,
      )?.avatar ?? null;
  const waiting = user ? needsAccess(user) : false;
  res.json({
    user,
    waitlist: waitingRoom(),
    waiting,
    queue:
      user && waiting ? { ...queueSnapshot(user), adminAccess: eligibleOwner(user) } : undefined,
    deviceLinked: !!req.desktopSession,
    localMode: localMode && !req.desktopSession && (!user || user.id === 'local'),
  });
});
app.get('/api/public/help', (_req, res) =>
  res.json({
    emails: (process.env.RUNLY_HELP_EMAILS || '')
      .split(',')
      .map((s) => s.trim())
      .filter((s) => z.email().safeParse(s).success),
  }),
);
app.get('/api/public/config', (_req, res) => res.json(waitingRoom() ? {} : { operationCredits }));
app.get('/api/public/launch-config', (_req, res) =>
  res.set('Cache-Control', 'no-store').json({
    sentry: process.env.SENTRY_PUBLIC_DSN || null,
    sentryEnvironment: process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV || 'development',
    welcomeAvailable: welcomeEnabled(),
  }),
);
app.get('/api/public/demo/download', (req, res) => {
  if (waitingRoom()) fail('The demo is closed during the waitlist.', 403);
  const { title, edition } = z
    .object({
      title: z.string().trim().min(1).max(demoHeadlineLimit),
      edition: z.enum(demoEditions),
    })
    .parse(req.query);
  res
    .set('Cache-Control', 'no-store')
    .attachment('index.html')
    .type('html')
    .send(renderDemoPage(title, edition));
});
app.use('/api', auth);
app.post(
  '/api/waitlist/admin-access',
  rateLimit({
    windowMs: 15 * 60000,
    limit: 5,
    keyGenerator: (req) => req.user.id,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many key attempts. Try again in 15 minutes.' },
  }),
  async (req, res) => {
    const { code } = z.strictObject({ code: z.string().min(1).max(128) }).parse(req.body);
    await unlockOwner(req, res, code);
    res.json({ ok: true });
  },
);
app.use('/api/waitlist', queueRouter);
app.use('/api', (req, res, next) => {
  if (needsAccess(req.user)) {
    res.status(403).json({ error: 'Your account is on the beta waitlist.', code: 'WAITLIST' });
    return;
  }
  next();
});
app.use('/api', (req, res, next) => {
  if (
    req.user.role !== 'admin' &&
    policy().maintenance &&
    !['/config', '/me', '/me/telemetry'].includes(req.path)
  ) {
    res.status(503).json({ error: 'Runly is undergoing maintenance' });
    return;
  }
  next();
});
app.post('/api/desktop/link', pairingLimit, linkCode);
app.get('/api/plan-events', (req, res) => {
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'private, no-store',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders();
  let last = '',
    ticks = 0;
  const check = () => {
    const user = sessionUser(req);
    if (!user || ++ticks > 100) {
      res.end();
      return;
    }
    if (user.plan !== last) {
      last = user.plan;
      res.write('data: ' + JSON.stringify({ id: user.id, plan: last }) + '\n\n');
    } else if (ticks % 5 === 0) res.write(': heartbeat\n\n');
  };
  const timer = setInterval(check, 3000);
  res.on('close', () => clearInterval(timer));
  check();
});
app.use('/api', enforceSurface);
app.use('/api', (req, res, next) => {
  if (req.method !== 'GET')
    track('workspace_action', req.user.id, {
      route: req.route?.path || req.path.replace(/[0-9a-f-]{36}/g, ':id'),
      requestId: res.getHeader('X-Request-ID'),
    });
  next();
});
app.use(
  '/api',
  chatRouter,
  pluginRouter,
  connectionRouter,
  transferRouter,
  filmDrive,
  editorRouter,
  feedbackRouter,
  projectKnowledgeRouter,
);
app.get('/api/admin/operations', (req, res) => {
  if (req.user.role !== 'admin') {
    res.status(403).json({ error: 'Administrator access required' });
    return;
  }
  res.set('Cache-Control', 'private, no-store').json(operations());
});
app.post('/api/admin/alerts/:id/acknowledge', (req, res) => {
  if (req.user.role !== 'admin') {
    res.status(403).json({ error: 'Administrator access required' });
    return;
  }
  transaction(() => {
    if (
      !run(
        'UPDATE alerts SET acknowledged_at=? WHERE id=? AND acknowledged_at IS NULL',
        Date.now(),
        String(req.params.id),
      ).changes
    )
      fail('Alert is no longer open', 409);
    audit(req.user.id, 'admin.alert.acknowledge', String(req.params.id));
  });
  res.json({ ok: true });
});
app.get('/api/admin/jobs/:id/activity', (req, res) => {
  if (req.user.role !== 'admin') {
    res.status(403).json({ error: 'Administrator access required' });
    return;
  }
  res.json(all('SELECT * FROM events WHERE job_id=? ORDER BY id', String(req.params.id)));
});
app.get('/api/me/telemetry', (req, res) =>
  res.json({
    posthog: process.env.POSTHOG_PROJECT_TOKEN || null,
    host: process.env.POSTHOG_HOST || 'https://us.i.posthog.com',
    sentry: process.env.SENTRY_PUBLIC_DSN || null,
    replay: !!one('SELECT telemetry_consent FROM users WHERE id=?', req.user.id)?.telemetry_consent,
  }),
);
app.patch('/api/me/telemetry', (req, res) => {
  const b = z.object({ replay: z.boolean() }).parse(req.body);
  run('UPDATE users SET telemetry_consent=? WHERE id=?', Number(b.replay), req.user.id);
  res.json({ ok: true });
});
app.get('/api/me', (req, res) => res.json({ user: req.user, localMode }));
app.patch('/api/me', (req, res) => {
  const body = z
    .object({ avatar: z.enum(avatars).optional(), name: z.string().trim().min(1).max(80) })
    .parse(req.body);
  transaction(() => {
    run(
      'UPDATE users SET name=?,profile_avatar=COALESCE(?,profile_avatar) WHERE id=?',
      body.name,
      body.avatar ?? null,
      req.user.id,
    );
    if (body.avatar) run('UPDATE waitlist SET avatar=? WHERE user_id=?', body.avatar, req.user.id);
  });
  res.json(publicUser(one('SELECT * FROM users WHERE id=?', req.user.id)));
});
app.post('/api/me/password', async (req, res) => {
  const b = z
    .object({ current: z.string().max(128), password: z.string().min(12).max(128) })
    .parse(req.body);
  if (supabaseEnabled())
    throw Object.assign(new Error('Password changes are managed by your identity service'), {
      status: 400,
    });
  const user = one('SELECT * FROM users WHERE id=?', req.user.id)!;
  if (!user.password || !(await checkPassword(b.current, user.password)))
    throw Object.assign(new Error('Current password is incorrect'), { status: 400 });
  const hash = await hashPassword(b.password);
  transaction(() => {
    run('UPDATE users SET password=? WHERE id=?', hash, req.user.id);
    run('DELETE FROM sessions WHERE user_id=?', req.user.id);
  });
  setSession(res, req.user.id);
  res.json({ ok: true });
});
app.get('/api/config', (req, res) => {
  if (!localMode) track('workspace_ready', req.user.id);
  res.json({
    localEditor: localEditor(req.user.id),
    announcement: policy().announcement,
    maintenance: policy().maintenance,
    models: modelCatalog(req.user.plan).filter(model => model.available),
    modelCatalog: modelCatalog(req.user.plan),
    managedAuth: supabaseEnabled(),
    waitlistVisible:
      one('SELECT visible FROM waitlist WHERE user_id=?', req.user.id)?.visible ?? null,
    kling: !!process.env.FAL_KEY,
    banana: !!process.env.GEMINI_API_KEY,
    higgsfield: !!one(
      "SELECT id FROM connections WHERE user_id=? AND provider='higgsfield' AND status='connected'",
      req.user.id,
    ),
    executionAvailable: false,
    plans,
    operationCredits,
    skills: approvedSkills,
    tools: toolRegistry.map((t) => ({ name: t.name, description: t.description })),
    checkoutPlans: subscriptions.map((p) => ({
      ...p,
      available: intervals.filter((i) => !!stripePrice(p.id, i)),
    })),
    billing: providerStatuses().find((p) => p.id === 'stripe')!.configured,
    plan: plans[req.user.plan as keyof typeof plans],
  });
});
app.get('/api/templates', (_req, res) => res.json(templates.map(({ files: _files, ...t }) => t)));
app.get('/api/projects', (req, res) => {
  const archived = req.query.archived === 'true' ? 1 : 0;
  res.json(
    all(
      `SELECT p.*,CASE WHEN p.owner_id=? THEN 'owner' ELSE (SELECT role FROM members WHERE project_id=p.id AND user_id=?) END role,
       (SELECT COUNT(*) FROM chats c WHERE c.project_id=p.id AND c.archived=0) chat_count,
       ${databaseSql.greatest}(p.updated_at,COALESCE((SELECT MAX(c.updated_at) FROM chats c WHERE c.project_id=p.id AND c.archived=0),0)) activity_at
       FROM projects p WHERE (p.owner_id=? OR EXISTS(SELECT 1 FROM members m WHERE m.project_id=p.id AND m.user_id=?))
       AND p.archived=? AND p.is_workspace=0 ORDER BY activity_at DESC,p.id LIMIT 200`,
      req.user.id,
      req.user.id,
      req.user.id,
      req.user.id,
      archived,
    ),
  );
});
const projectSchema = z.object({
  name: z.string().trim().min(1).max(100),
  kind: z.enum(['app', 'image', 'video', 'document', 'automation']),
  description: z.string().max(4000).default(''),
  icon: z.enum(projectIcons).default('folder'),
  instructions: z.string().max(8000).default(''),
  templateId: z.string().optional(),
  files: z
    .array(z.object({ path: z.string().max(200), content: z.string().max(200000) }))
    .max(80)
    .optional(),
});
app.post('/api/projects', (req, res) => {
  const b = projectSchema.parse(req.body);
  if (b.files?.length) {
    if (b.templateId || b.files.reduce((n, f) => n + Buffer.byteLength(f.content), 0) > 1000000)
      fail('Choose up to 1 MB of files without a template.');
    const names = new Set<string>();
    for (const { path, content } of b.files) {
      const key = safePath(path).toLowerCase();
      if (
        names.has(key) ||
        key.split('/').some((part) => part.startsWith('.')) ||
        content.includes('\0') ||
        Buffer.byteLength(content) > 200000
      )
        fail('Check for duplicate names, hidden files, binary files or files over 200 KB.');
      names.add(key);
    }
  }
  if (one('SELECT COUNT(*) n FROM projects WHERE owner_id=?', req.user.id)!.n >= 200)
    throw Object.assign(new Error('Your workspace has reached its 200-project limit'), {
      status: 409,
    });
  const template = b.templateId ? templates.find((t) => t.id === b.templateId) : undefined;
  if (b.templateId && !template)
    throw Object.assign(new Error('Template not found'), { status: 404 });
  const projectId = id();
  let chatId: string | undefined;
  transaction(() => {
    const now = Date.now();
    run(
      'INSERT INTO projects(id,owner_id,name,kind,description,created_at,updated_at,icon,instructions) VALUES(?,?,?,?,?,?,?,?,?)',
      projectId,
      req.user.id,
      b.name,
      template?.kind || b.kind,
      b.description,
      now,
      now,
      b.icon,
      b.instructions,
    );
    for (const f of b.files || [])
      run('INSERT INTO files VALUES(?,?,?,?)', projectId, f.path, f.content, now);
    if (template)
      for (const [path, content] of Object.entries(template.files))
        run('INSERT INTO files VALUES(?,?,?,?)', projectId, path, content, now);
    if (template) {
      chatId = defaultChat(projectId, req.user.id).id;
      run(
        'INSERT INTO chat_files SELECT ?,path,content,updated_at FROM files WHERE project_id=?',
        chatId!,
        projectId,
      );
    }
  });
  audit(req.user.id, 'project.create', projectId);
  track('project_created', req.user.id, { projectId, kind: template?.kind || b.kind });
  res.status(201).json({ ...access(projectId, req.user.id), chatId });
});
// A stable client intent survives authentication and network retries without duplicating projects or paid runs.
app.post('/api/projects/start', (req, res) => {
  const body = z
    .object({
      requestId: z.string().uuid(),
      prompt: z.string().trim().min(1).max(4000),
      kind: z.enum(['app', 'automation']).default('app'),
    })
    .parse(req.body);
  const previous = one(
    'SELECT * FROM project_intents WHERE user_id=? AND request_id=?',
    req.user.id,
    body.requestId,
  );
  if (previous) {
    const original = access(previous.project_id, req.user.id);
    if (original.description !== body.prompt || original.kind !== body.kind)
      throw Object.assign(
        new Error(
          'This request has already started a different brief. Start a new request for your changes',
        ),
        { status: 409 },
      );
    const chatId =
      previous.chat_id ||
      (previous.job_id && one('SELECT chat_id FROM jobs WHERE id=?', previous.job_id)?.chat_id);
    const chat = chatId ? chatAccess(chatId, req.user.id) : defaultChat(original.id, req.user.id);
    const project = access(chat.project_id, req.user.id);
    res.json({
      project,
      chat,
      jobId: previous.job_id,
      runError: previous.run_error,
    });
    return;
  }
  if (one('SELECT COUNT(*) n FROM projects WHERE owner_id=?', req.user.id)!.n >= 200)
    throw Object.assign(new Error('Your workspace has reached its 200-project limit'), {
      status: 409,
    });
  const projectId = id();
  transaction(() => {
    const now = Date.now();
    run(
      'INSERT INTO projects(id,owner_id,name,kind,description,created_at,updated_at) VALUES(?,?,?,?,?,?,?)',
      projectId,
      req.user.id,
      body.prompt.split('\n')[0].slice(0, 64),
      body.kind,
      body.prompt,
      now,
      now,
    );
    run(
      'INSERT INTO project_intents(user_id,request_id,project_id) VALUES(?,?,?)',
      req.user.id,
      body.requestId,
      projectId,
    );
    audit(req.user.id, 'project.start', projectId);
  });
  track('project_created', req.user.id, { projectId, kind: body.kind, source: 'landing' });
  const chat = defaultChat(projectId, req.user.id);
  let jobId: string | null = null,
    runError: string | null = null;
  try {
    jobId = enqueue(req.user, projectId, 'agent', body.prompt, {
      model: 'auto',
      chatId: chat.id,
      requestId: String(res.getHeader('X-Request-ID')),
    }).id;
  } catch (error) {
    // Keep the original brief even when credits or provider configuration prevent a run.
    runError =
      error instanceof Error ? error.message : 'The run could not start. Your brief is saved';
    run('UPDATE chats SET draft=? WHERE id=?', body.prompt, chat.id);
  }
  run(
    'UPDATE project_intents SET job_id=?,run_error=?,chat_id=? WHERE user_id=? AND request_id=?',
    jobId,
    runError,
    chat.id,
    req.user.id,
    body.requestId,
  );
  res.status(201).json({
    project: access(projectId, req.user.id),
    chat,
    jobId,
    runError,
  });
});
app.get('/api/projects/:id', (req, res) => res.json(access(String(req.params.id), req.user.id)));
app.patch('/api/projects/:id', (req, res) => {
  const p = access(String(req.params.id), req.user.id, true);
  const b = z
    .object({
      name: z.string().trim().min(1).max(100).optional(),
      archived: z.boolean().optional(),
      description: z.string().max(16000).optional(),
      icon: z.enum(projectIcons).optional(),
      instructions: z.string().max(8000).optional(),
    })
    .parse(req.body);
  run(
    'UPDATE projects SET name=?,archived=?,updated_at=?,icon=?,instructions=? WHERE id=?',
    b.name || p.name,
    b.archived === undefined ? p.archived : Number(b.archived),
    Date.now(),
    b.icon ?? p.icon,
    b.instructions ?? p.instructions,
    p.id,
  );
  if (b.description !== undefined)
    run('UPDATE projects SET description=? WHERE id=?', b.description, p.id);
  res.json(access(p.id, req.user.id));
});
app.delete('/api/projects/:id', (req, res) => {
  const p = access(String(req.params.id), req.user.id, true);
  if (p.role !== 'owner')
    throw Object.assign(new Error('Only the owner can delete this project'), { status: 403 });
  if (
    one("SELECT id FROM jobs WHERE project_id=? AND status IN ('queued','running','waiting')", p.id)
  )
    throw Object.assign(new Error('Finish active runs before deleting the project'), {
      status: 409,
    });
  run('DELETE FROM projects WHERE id=?', p.id);
  audit(req.user.id, 'project.delete', p.id);
  res.json({ ok: true });
});
app.get('/api/projects/:id/files', (req, res) => {
  access(String(req.params.id), req.user.id);
  res.json(
    all(
      'SELECT path,content,updated_at FROM files WHERE project_id=? ORDER BY path',
      String(req.params.id),
    ),
  );
});
app.get('/api/chats/:id/files', (req, res) => {
  const chat = chatAccess(String(req.params.id), req.user.id);
  res.json(filesFor(chat.project_id, chat.id).list());
});
app.put('/api/chats/:id/files', (req, res) => {
  const chat = chatAccess(String(req.params.id), req.user.id, true);
  const b = z.object({ path: z.string(), content: z.string().max(200000) }).parse(req.body);
  filesFor(chat.project_id, chat.id).save(b.path, b.content);
  run('UPDATE chats SET updated_at=? WHERE id=?', Date.now(), chat.id);
  res.json({ ok: true });
});
app.use('/api', publications);
app.put('/api/projects/:id/files', (req, res) => {
  const p = access(String(req.params.id), req.user.id, true);
  const b = z.object({ path: z.string(), content: z.string().max(200000) }).parse(req.body);
  safePath(b.path);
  const usage = one(
    'SELECT COUNT(*) n,COALESCE(SUM(length(content)),0) bytes FROM files WHERE project_id=? AND path<>?',
    p.id,
    b.path,
  )!;
  if (usage.n >= 200 || usage.bytes + b.content.length > 2000000)
    throw Object.assign(new Error('Project file limit reached'), { status: 413 });
  run(
    'INSERT INTO files VALUES(?,?,?,?) ON CONFLICT(project_id,path) DO UPDATE SET content=excluded.content,updated_at=excluded.updated_at',
    p.id,
    b.path,
    b.content,
    Date.now(),
  );
  run('UPDATE projects SET updated_at=? WHERE id=?', Date.now(), p.id);
  res.json({ ok: true });
});
app.delete('/api/projects/:id/files', (req, res) => {
  const p = access(String(req.params.id), req.user.id, true);
  const b = z.object({ path: z.string() }).parse(req.body);
  safePath(b.path);
  run('DELETE FROM files WHERE project_id=? AND path=?', p.id, b.path);
  res.json({ ok: true });
});
app.get('/api/projects/:id/messages', (req, res) => {
  access(String(req.params.id), req.user.id);
  res.json(
    all('SELECT * FROM messages WHERE project_id=? ORDER BY created_at', String(req.params.id)),
  );
});
app.get('/api/projects/:id/jobs', (req, res) => {
  access(String(req.params.id), req.user.id);
  res.json(
    all(
      'SELECT * FROM jobs WHERE project_id=? ORDER BY created_at DESC LIMIT 100',
      String(req.params.id),
    ),
  );
});
app.post('/api/projects/:id/reference', async (req, res) => {
  const p = access(String(req.params.id), req.user.id, true);
  const body = z
    .object({
      chatId: z.string().uuid().optional(),
      name: z.string().min(1).max(200),
      base64: z.string().max(2800000),
    })
    .parse(req.body);
  if (body.chatId && chatAccess(body.chatId, req.user.id, true).project_id !== p.id)
    fail('Invalid conversation', 404);
  const bytes = Buffer.from(body.base64, 'base64');
  if (
    bytes.length > 2_000_000 ||
    bytes.length < 24 ||
    !bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  )
    throw Object.assign(new Error('Choose a PNG image smaller than 2 MB'), { status: 400 });
  const width = bytes.readUInt32BE(16),
    height = bytes.readUInt32BE(20);
  if (!width || !height || width > 8192 || height > 8192)
    throw Object.assign(new Error('Image dimensions must be between 1 and 8192 pixels'), {
      status: 400,
    });
  if (one('SELECT COUNT(*) n FROM jobs WHERE project_id=?', p.id)!.n >= 500)
    throw Object.assign(new Error('Project media limit reached'), { status: 409 });
  const jobId = id();
  await mkdir(mediaPath, { recursive: true });
  await writeFile(join(mediaPath, jobId + '.png'), bytes);
  run(
    'INSERT INTO jobs(id,project_id,user_id,kind,status,prompt,config,result,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)',
    jobId,
    p.id,
    req.user.id,
    'image',
    'completed',
    'Reference: ' + body.name,
    '{}',
    JSON.stringify({ url: '/api/media/' + jobId, extension: 'png', source: 'upload' }),
    Date.now(),
    Date.now(),
  );
  if (body.chatId) run('UPDATE jobs SET chat_id=? WHERE id=?', body.chatId, jobId);
  res.status(201).json({ id: jobId });
});
app.post('/api/projects/:id/jobs', (req, res) => {
  const p = access(String(req.params.id), req.user.id, true);
  const b = z
    .object({
      kind: z.enum(['chat', 'agent', 'image', 'video']),
      prompt: z.string().trim().min(1).max(16000),
      config: z
        .object({
          model: z.string().optional(),
          allowExecution: z.boolean().optional(),
          imageSize: z.enum(['1K', '2K', '4K']).optional(),
          videoQuality: z.enum(['flash', '720p', '1080p', '4k']).optional(),
          duration: z.union([z.literal(3), z.literal(5), z.literal(10)]).optional(),
          imageSource: z.enum(['auto', 'higgsfield']).optional(),
          ratio: z.enum(['square', 'portrait', 'landscape']).optional(),
          referenceJobId: z.string().uuid().optional(),
          chatId: z.string().uuid().optional(),
          pluginIds: z.array(z.string()).max(20).optional(),
        })
        .default({}),
    })
    .parse(req.body);
  if (!b.config.chatId && b.kind !== 'chat') fail('Start this run from a conversation', 409);
  res.status(202).json(
    enqueue(req.user, p.id, b.kind, b.prompt, {
      ...b.config,
      model: b.config.model || 'auto',
      requestId: String(res.getHeader('X-Request-ID')),
    }),
  );
});
app.get('/api/jobs/:id/events', (req, res) => {
  const job = one('SELECT * FROM jobs WHERE id=?', String(req.params.id));
  if (!job) throw Object.assign(new Error('Run not found'), { status: 404 });
  access(job.project_id, req.user.id);
  let cursor = Math.max(0, Number(req.query.after) || Number(req.headers['last-event-id']) || 0);
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });
  res.flushHeaders();
  const send = () => {
    try {
      const user = sessionUser(req);
      if (!user || user.id !== req.user.id || needsAccess(user)) throw Error('Session expired');
      access(job.project_id, req.user.id);
    } catch {
      res.end();
      return;
    }
    for (const e of all(
      'SELECT * FROM events WHERE job_id=? AND id>? ORDER BY id LIMIT 500',
      job.id,
      cursor,
    )) {
      res.write(`id: ${e.id}\ndata: ${JSON.stringify(e)}\n\n`);
      cursor = e.id;
    }
    const current = one('SELECT status FROM jobs WHERE id=?', job.id);
    if (
      !current ||
      (['completed', 'failed', 'cancelled'].includes(current.status) &&
        !one('SELECT id FROM events WHERE job_id=? AND id>? LIMIT 1', job.id, cursor))
    ) {
      res.write('event: end\ndata: {}\n\n');
      res.end();
    } else res.write(': keepalive\n\n');
  };
  const interval = setInterval(send, 150);
  res.on('close', () => clearInterval(interval));
  send();
});
app.post('/api/jobs/:id/cancel', (req, res) => {
  const job = one('SELECT * FROM jobs WHERE id=?', String(req.params.id));
  if (!job) throw Object.assign(new Error('Run not found'), { status: 404 });
  access(job.project_id, req.user.id, true);
  cancelJob(job);
  res.json({ ok: true });
});
app.get('/api/assets', (req, res) => {
  const rows = all(
    `SELECT j.id,j.project_id,j.prompt,j.result,j.created_at,p.name AS project_name
    FROM jobs j JOIN projects p ON p.id=j.project_id
    WHERE j.status='completed' AND (p.owner_id=? OR EXISTS(
      SELECT 1 FROM members m WHERE m.project_id=p.id AND m.user_id=?
    )) ORDER BY j.created_at DESC`,
    req.user.id,
    req.user.id,
  );
  res.json(
    rows.flatMap((row) => {
      const result = JSON.parse(row.result || '{}');
      if (!['png', 'jpg', 'webp', 'mp4'].includes(result.extension)) return [];
      return [
        {
          id: row.id,
          project_id: row.project_id,
          name: row.prompt || row.project_name,
          project_name: row.project_name,
          created_at: row.created_at,
          kind: result.extension === 'mp4' ? 'video' : 'image',
          extension: result.extension,
          src: '/api/media/' + row.id,
        },
      ];
    }),
  );
});
app.get('/api/media/:id', (req, res) => {
  const job = one('SELECT * FROM jobs WHERE id=? AND status=?', String(req.params.id), 'completed');
  if (!job) throw Object.assign(new Error('Media not found'), { status: 404 });
  access(job.project_id, req.user.id);
  const result = JSON.parse(job.result || '{}');
  if (!['png', 'jpg', 'webp', 'mp4'].includes(result.extension))
    throw Object.assign(new Error('Media not found'), { status: 404 });
  res.set('Cache-Control', 'private, max-age=3600');
  res.sendFile(join(mediaPath, job.id + '.' + result.extension));
});
app.get('/api/projects/:id/members', (req, res) => {
  const p = access(String(req.params.id), req.user.id);
  res.json(
    all(
      'SELECT u.id,u.name,u.email,m.role FROM members m JOIN users u ON u.id=m.user_id WHERE m.project_id=?',
      p.id,
    ),
  );
});
app.post('/api/projects/:id/members', (req, res) => {
  const p = access(String(req.params.id), req.user.id, true);
  if (p.role !== 'owner')
    throw Object.assign(new Error('Only the owner can manage access'), { status: 403 });
  const b = z.object({ email, role: z.enum(['viewer', 'editor']) }).parse(req.body);
  const user = one('SELECT id FROM users WHERE email=?', b.email);
  if (!user)
    throw Object.assign(new Error('This person needs a Runly account before you can add them'), {
      status: 404,
    });
  if (user.id === req.user.id)
    throw Object.assign(new Error('You already own this project'), { status: 409 });
  run(
    'INSERT INTO members VALUES(?,?,?) ON CONFLICT(project_id,user_id) DO UPDATE SET role=excluded.role',
    p.id,
    user.id,
    b.role,
  );
  audit(req.user.id, 'member.add', p.id);
  res.json({ ok: true });
});
app.delete('/api/projects/:id/members/:userId', (req, res) => {
  const p = access(String(req.params.id), req.user.id, true);
  if (p.role !== 'owner')
    throw Object.assign(new Error('Only the owner can manage access'), { status: 403 });
  run('DELETE FROM members WHERE project_id=? AND user_id=?', p.id, String(req.params.userId));
  res.json({ ok: true });
});
app.post('/api/usage/sponsor', sponsorPlacement);
app.get('/api/usage', (req, res) =>
  res.json({
    ...statement(req.user.id),
    sponsorAvailable: req.user.plan === 'free' && sponsorAvailable(),
    plan: req.user.plan,
    tokens: one(
      'SELECT COALESCE(SUM(input_tokens),0) AS input,COALESCE(SUM(output_tokens),0) AS output FROM usage WHERE user_id=?',
      req.user.id,
    ),
    ledger: all(
      `SELECT l.amount,l.reason,l.created_at,a.reward_nanos FROM ledger l
       LEFT JOIN ad_rewards a ON l.reference=('ad:' || a.event_id) AND a.user_id=l.user_id
       WHERE l.user_id=? AND l.reason NOT IN ('Budget reservation','Budget settlement')
       ORDER BY l.created_at DESC LIMIT 100`,
      req.user.id,
    ),
    usage: all(
      'SELECT * FROM usage WHERE user_id=? ORDER BY created_at DESC LIMIT 100',
      req.user.id,
    ),
  }),
);
app.post('/api/billing/checkout', async (req, res) => {
  const tier = subscriptions.find((p) => p.id === req.body?.plan);
  if (!tier) fail('Choose a subscription plan.');
  const interval = z.enum(intervals).default('monthly').parse(req.body?.interval);
  if(interval!=='monthly')fail('Choose a monthly subscription.',400);
  if(process.env.NODE_ENV==='production' && !verifiedModelBilling())fail('Verified AI billing is unavailable.',503);
  const amount = rate(tier.dollars, interval);
  const priceId = stripePrice(tier.id, interval);
  if (!priceId || !process.env.STRIPE_WEBHOOK_SECRET)
    throw Object.assign(new Error('Subscriptions are not configured yet'), { status: 503 });
  if (req.user.id === 'local')
    throw Object.assign(new Error('Create an account before purchasing a subscription'), {
      status: 400,
    });
  if (subscriptions.some((p) => p.id === req.user.plan))
    fail('Manage your existing subscription in billing.', 409);
  const stripe = stripeClient();
  const price = await stripe.prices.retrieve(priceId);
  if (
    !price.active ||
    price.currency !== 'usd' ||
    price.unit_amount !== amount.total ||
    price.recurring?.interval !== 'month' ||
    price.recurring.interval_count !== 1 ||
    price.recurring.usage_type !== 'licensed'
  )
    fail('This billing period is unavailable for the selected plan.', 503);
  let user = one('SELECT * FROM users WHERE id=?', req.user.id)!;
  if (!user.stripe_customer) {
    const customer = await stripe.customers.create(
      { email: user.email, name: user.name, metadata: { runly_user_id: user.id } },
      { idempotencyKey: 'customer:' + user.id },
    );
    run('UPDATE users SET stripe_customer=? WHERE id=?', customer.id, user.id);
    user = one('SELECT * FROM users WHERE id=?', user.id)!;
  }
  const origin = process.env.APP_ORIGIN!;
  if (!origin) throw new Error('APP_ORIGIN is required for billing');
  const session = await stripe.checkout.sessions.create({
    mode: 'subscription',
    customer: user.stripe_customer,
    client_reference_id: user.id,
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: origin + '/usage?checkout=complete',
    cancel_url: origin + '/usage',
  });
  res.json({ url: session.url });
});
app.post('/api/billing/portal', async (req, res) => {
  const user = one('SELECT stripe_customer FROM users WHERE id=?', req.user.id)!;
  if (!user.stripe_customer)
    throw Object.assign(new Error('No billing account is linked yet'), { status: 400 });
  const session = await stripeClient().billingPortal.sessions.create({
    customer: user.stripe_customer,
    return_url: process.env.APP_ORIGIN + '/usage',
    ...(process.env.STRIPE_PORTAL_CONFIGURATION_ID?{configuration:process.env.STRIPE_PORTAL_CONFIGURATION_ID}:{}),
  });
  res.json({ url: session.url });
});
app.use('/api/admin', (req, res, next) => {
  if (req.user.role !== 'admin') {
    res.status(403).json({ error: 'Administrator access required' });
    return;
  }
  next();
});
app.use('/api/admin/waitlist', betaAdmin);
app.use('/api/admin', management);
app.get('/api/admin', (_req, res) =>
  res.json({
    users: all(
      'SELECT id,name,email,credits,plan,created_at FROM users ORDER BY created_at DESC LIMIT 200',
    ),
    jobs: all(
      'SELECT id,project_id,user_id,chat_id,kind,status,error,started_at,finished_at,created_at FROM jobs ORDER BY created_at DESC LIMIT 100',
    ),
    costs: all(
      'SELECT provider,SUM(input_tokens) input_tokens,SUM(output_tokens) output_tokens,SUM(cost_usd) cost_usd,SUM(CASE WHEN cost_usd IS NULL THEN 1 ELSE 0 END) unpriced FROM usage GROUP BY provider',
    ),
    audit: all('SELECT * FROM audit ORDER BY created_at DESC LIMIT 100'),
  }),
);
app.post('/api/admin/credits', (req, res) => {
  const b = z
    .object({
      userId: z.string(),
      amount: z.number().int().min(1).max(100000),
      reason: z.string().trim().min(3).max(200),
    })
    .parse(req.body);
  if (!one('SELECT id FROM users WHERE id=?', b.userId))
    throw Object.assign(new Error('Account not found'), { status: 404 });
  transaction(() => {
    grantCredits(b.userId, b.amount, b.reason, 'grant:' + id());
    audit(req.user.id, 'credits.grant:' + b.amount, b.userId);
  });
  res.json({ ok: true });
});
app.use('/api', (_req, res) => res.status(404).json({ error: 'Endpoint not found' }));
const installer = resolve('dist/downloads/RunlySetup.exe');
app.get('/downloads/RunlySetup.exe', (_req, res) => {
  res.set('Cache-Control', 'no-store');
  if (!existsSync(installer)) return void res.sendStatus(404);
  res.download(installer);
});
const clientPath = resolve('dist/client');
if (existsSync(clientPath)) {
  app.use(express.static(clientPath, { index: false }));
  app.get('/{*path}', async (req, res) => {
    const entry = join(clientPath, 'index.html');
    if (!knownPage(req.path)) res.status(404);
    res.set('Cache-Control', 'private, no-store');
    if (waitingRoom() && !req.cookies.runly_session) {
      const html = await readFile(entry, 'utf8');
      res
        .type('html')
        .send(html.replace('<head>', '<head><meta name="runly-entry" content="guest">'));
    } else res.sendFile(entry);
  });
}
app.use((error: any, req: Request, res: Response, _next: NextFunction) => {
  const status = error instanceof ZodError ? 400 : error.status || 500;
  if (status >= 500)
    captureError(error, {
      userId: req.user?.id,
      requestId: String(res.getHeader('X-Request-ID')),
      method: req.method,
    });
  if (res.headersSent) return;
  if (error instanceof ZodError) {
    res.status(400).json({ error: error.issues.map((i) => i.message).join('; ') });
    return;
  }
  if (status === 500) console.error(JSON.stringify({ level: 'error', message: error.message }));
  res.status(status).json({
    error: status === 500 ? 'Something went wrong. Your saved work is safe' : error.message,
  });
});

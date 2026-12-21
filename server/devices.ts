import { randomBytes, createHmac, createHash } from 'node:crypto';
import http from 'node:http';
import https from 'node:https';
import express, { type RequestHandler } from 'express';
import { z } from 'zod';
import { localMode, sessionDigest } from './auth.js';
import { one, run, transaction } from './db.js';

const shell = localMode && !!process.env.RUNLY_DESKTOP_KEY;
const codeSchema = z.string().regex(/^[A-F0-9]{16}$/);
const hex = z.string().regex(/^[a-f0-9]{64}$/);
const challengeFor = (secret:string) => createHash('sha256').update(secret).digest('hex');
const digestCode = (code: string) => sessionDigest('link:' + code);
const digestDevice = (token: string) => sessionDigest('desktop:' + token);

// Devices inherit the signed-in session’s expiry and revocation, never its admin privileges.
export const linkCode: RequestHandler = (req, res) => {
  if (shell || req.desktopSession || !req.cookies.runly_session) return void res.sendStatus(403);
  const parent = sessionDigest(req.cookies.runly_session);
  const challenge=hex.optional().parse(req.body?.challenge);
  const code = challenge ? 'browser:'+challenge : randomBytes(8).toString('hex').toUpperCase();
  transaction(() => {
    run(
      'DELETE FROM desktop_links WHERE expires_at<=? OR (parent=? AND pending=1)',
      Date.now(),
      parent,
    );
    run('INSERT INTO desktop_links VALUES(?,?,?,1)', digestCode(code), parent, Date.now() + 120000);
  });
  res.set('Cache-Control', 'no-store').json(challenge ? {approved:true} : { code });
};
export const redeem: RequestHandler = (req, res) => {
  if (shell) return void res.sendStatus(404);
  const browser=req.path.endsWith('/claim');
  const token=hex.parse(req.body?.token);
  const code=browser ? 'browser:'+challengeFor(hex.parse(req.body?.secret)) : codeSchema.parse(req.body?.code);
  const ok = transaction(() => {
    const row = one(
      'SELECT d.parent,s.expires_at FROM desktop_links d JOIN sessions s ON d.parent=s.token WHERE d.digest=? AND d.pending=1 AND d.expires_at>? AND s.expires_at>?',
      digestCode(code),
      Date.now(),
      Date.now(),
    );
    if (!row) return false;
    run('DELETE FROM desktop_links WHERE digest=?', digestCode(code));
    run(
      'INSERT INTO desktop_links VALUES(?,?,?,0)',
      digestDevice(token),
      row.parent,
      row.expires_at,
    );
    return true;
  });
  if (!ok && browser) return void res.status(202).json({linked:false});
  if (!ok)
    return void res
      .status(400)
      .json({ error: 'That code expired or was already used. Get a new code on the website.' });
  res.json({ linked: true });
};
export const attachDevice: RequestHandler = (req, res, next) => {
  const raw = req.get('X-Runly-Device');
  if (!raw) return next();
  delete req.headers['x-runly-device'];
  const digest = digestDevice(raw);
  const row = one(
    'SELECT parent FROM desktop_links WHERE digest=? AND pending=0 AND expires_at>?',
    digest,
    Date.now(),
  );
  if (!row) return void res.status(401).json({ error: 'Sign in again to reconnect this PC.' });
  if (req.path === '/auth/logout' && req.method === 'POST') {
    run('DELETE FROM desktop_links WHERE digest=?', digest);
    return void res.json({ ok: true });
  }
  if (
    /^\/(auth|admin|billing|waitlist|desktop)(\/|$)/i.test(req.path) ||
    req.path === '/me/password'
  )
    return void res.sendStatus(403);
  req.cookies = {};
  req.desktopSession = row.parent;
  next();
};
export const enforceSurface: RequestHandler = (req, res, next) => {
  if (shell && /^\/(admin|billing)(\/|$)/i.test(req.path)) return void res.sendStatus(403);
  if (
    shell ||
    req.desktopSession ||
    /^\/(admin|billing|me)(\/|$)|^\/(config|usage|usage\/sponsor)$|^\/connections\/[\w-]+\/callback$/.test(
      req.path,
    )
  )
    return next();
  res.status(403).json({ error: 'Open the Runly desktop app to use your workspace.' });
};

// Only the authenticated loopback shell can reach this router. The upstream is fixed
// at build time. Never forward browser cookies, redirects, or arbitrary request headers.
export function desktopProxy(video?: RequestHandler) {
  const router = express.Router();
  const site = new URL(process.env.RUNLY_SITE_ORIGIN!);
  if (
    !['http://127.0.0.1:5182', 'https://runly-ai.xyz'].includes(site.origin) &&
    !(process.env.NODE_ENV === 'test' && site.hostname === '127.0.0.1')
  )
    throw Error('Invalid Runly website');
  const salt = 'device:' + site.origin;
  const key = process.env.RUNLY_DEVICE_SECRET!;
  delete process.env.RUNLY_DEVICE_SECRET;
  const derive = (nonce: string) =>
    createHmac('sha256', key)
      .update(salt + nonce)
      .digest('hex');
  const saved = () => one('SELECT nonce FROM local_device WHERE site=?', site.origin)?.nonce;
  const forget = () => run('DELETE FROM local_device WHERE site=?', site.origin);
  run('CREATE TABLE IF NOT EXISTS local_device(site TEXT PRIMARY KEY,nonce TEXT NOT NULL)');
  router.use((req, res, next) => {
    if (
      (req.get('origin') && req.get('origin') !== process.env.APP_ORIGIN) ||
      req.get('sec-fetch-site') === 'cross-site'
    )
      return void res.sendStatus(403);
    next();
  });
  router.get('/desktop/status', (_req, res) =>
    res.set('Cache-Control', 'no-store').json({ linked: !!saved(), site: site.origin }),
  );
  router.post('/desktop/connect', express.json({ limit: '1kb' }), async (req, res) => {
    if (saved())
      return void res.status(409).json({ error: 'Disconnect your current account first.' });
    const code = codeSchema.parse(req.body?.code);
    const nonce = randomBytes(24).toString('hex');
    try {
      const response = await fetch(site.origin + '/api/desktop/redeem', {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(10000),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, token: derive(nonce) }),
      });
      if (!response.ok || !(await response.json()).linked)
        return void res.status(400).json({ error: 'Check the code or request a fresh one.' });
      run('INSERT INTO local_device VALUES(?,?)', site.origin, nonce);
      res.json({ linked: true });
    } catch {
      res.status(503).json({ error: 'Could not reach the Runly account site.' });
    }
  });
  router.use((req, res, next) => {
    const nonce = saved();
    if (!nonce) return next();
    // Keep source footage on the PC. This router runs only behind the native
    // loopback key and same-origin checks. Never proxy a failed local render.
    if (req.method === 'POST' && /^\/editor\/(export|pauses|scenes|beats|voice)\/?$/i.test(req.path)) {
      if (!video) return void res.sendStatus(503);
      return video(req, res, next);
    }
    const target = new URL('/api' + req.url, site.origin);
    if (target.origin !== site.origin || !target.pathname.startsWith('/api/'))
      return void res.sendStatus(400);
    const logout = req.path === '/auth/logout' && req.method === 'POST';
    if (logout) forget();
    const headers: http.OutgoingHttpHeaders = { 'X-Runly-Device': derive(nonce) };
    for (const h of [
      'content-type',
      'content-length',
      'range',
      'last-event-id',
      'accept',
      'x-runly-drive',
    ])
      if (req.get(h)) headers[h] = req.get(h);
    const upstream = (site.protocol === 'https:' ? https : http).request(
      target,
      { method: req.method, headers },
      (stream) => {
        const status = stream.statusCode || 502;
        // Stay linked until explicit disconnect. A failed request must never switch subsequent writes to a local project.
        if (status >= 300 && status < 400) {
          stream.resume();
          res.sendStatus(502);
          return;
        }
        res.status(status).set('Cache-Control', 'private, no-store');
        for (const h of [
          'content-type',
          'content-length',
          'content-range',
          'accept-ranges',
          'content-disposition',
        ])
          if (stream.headers[h]) res.set(h, String(stream.headers[h]));
        stream.on('error', () => res.destroy()).pipe(res);
      },
    );
    upstream.setTimeout(120000, () => upstream.destroy(new Error('Request timed out')));
    upstream.on('error', () => {
      if (res.headersSent) res.destroy();
      else if (logout) res.json({ ok: true });
      else
        res.status(503).json({ error: 'The Runly account site is offline. Reconnect and retry.' });
    });
    res.on('close', () => upstream.destroy());
    req.pipe(upstream);
  });
  return router;
}

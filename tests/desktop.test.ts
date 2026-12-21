import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import { AddressInfo } from 'node:net';

test('Only linked desktop sessions can work. Billing follows the signed-in user.', async (t) => {
  Object.assign(process.env, {
    DATABASE_PATH: ':memory:',
    DATABASE_URL: '',
    AUTH_BACKEND: 'local',
    LOCAL_MODE: 'true',
    WAITLIST_ENABLED: 'false',
    NODE_ENV: 'test',
    APP_ORIGIN: 'http://127.0.0.1:5182',
    RUNLY_DESKTOP_KEY: '',
    RUNLY_SITE_ORIGIN: 'http://127.0.0.1:5182',
    RUNLY_DEVICE_SECRET: randomBytes(32).toString('hex'),
  });
  const { app } = await import('../server/app.js');
  const { run, db } = await import('../server/db.js');
  const { desktopProxy } = await import('../server/devices.js');
  const { pluginInstructions } = await import('../server/plugins.js');
  const web = app.listen(0, '127.0.0.1');
  await once(web, 'listening');
  process.env.RUNLY_SITE_ORIGIN = 'http://127.0.0.1:' + (web.address() as AddressInfo).port;
  const win = express().use('/api', desktopProxy()).listen(0, '127.0.0.1');
  await once(win, 'listening');
  t.after(() => {
    win.closeAllConnections();
    web.closeAllConnections();
    win.close();
    web.close();
    db.close();
  });
  const base = process.env.RUNLY_SITE_ORIGIN + '/api';
  const client = 'http://127.0.0.1:' + (win.address() as AddressInfo).port + '/api';
  let cookie = '';
  const request = (root: string, path: string, body?: object, method?: string) =>
    fetch(root + path, {
      method: method ?? (body ? 'POST' : 'GET'),
      headers: { 'Content-Type': 'application/json', ...(root === base ? { cookie } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(10000),
    });
  const register = await request(base, '/auth/register', {
    name: 'Test',
    email: 'runly@example.com',
    password: randomBytes(18).toString('hex'),
  });
  assert.equal(register.status, 201);
  const account = await register.json();
  cookie = register.headers.get('set-cookie')!.split(';')[0];
  assert.equal((await request(base, '/chats')).status, 403);
  assert.equal((await request(base, '/admin')).status, 403);
  const { code } = await (await request(base, '/desktop/link', {})).json();
  assert.equal((await request(client, '/desktop/connect', { code })).status, 200);
  assert.equal(
    (await request(base, '/desktop/redeem', { code, token: randomBytes(32).toString('hex') }))
      .status,
    400,
  );
  assert.equal((await request(client, '/admin')).status, 403);
  assert.equal((await request(client, '/billing/checkout', {})).status, 403);
  const linked = await (await request(client, '/session')).json();
  assert.equal(linked.user.id, account.id);
  assert.equal(linked.deviceLinked, true);
  assert.equal((await request(client, '/editor/templates')).status, 200);
  assert.equal((await request(client, '/film-drive')).status, 403);
  // A linked account can't route raw footage into either chat store.
  assert.equal((await request(client, '/editor/export?chat=test', {})).status, 503);
  assert.equal((await request(base, '/editor/templates')).status, 403);
  const project = await (
    await request(client, '/projects', {
      kind: 'app',
      name: 'Test',
      files: [{ path: 'src/test.ts', content: 'const number = 123' }],
    })
  ).json();
  assert.ok(project.id);
  assert.equal(
    (
      await request(client, '/projects', {
        kind: 'app',
        name: 'Secret',
        files: [{ path: 'sub/.env', content: 'ignored' }],
      })
    ).status,
    400,
  );
  const chat = await (await request(client, '/chats', { projectId: project.id })).json();
  const snapshot = await (await request(client, '/chats/' + chat.id + '/snapshot')).json();
  assert.equal(snapshot.files[0].path, 'src/test.ts');
  assert.equal(pluginInstructions(account.id), '');
  assert.equal(
    (await request(client, '/plugins/skill-motion', { enabled: true }, 'PATCH')).status,
    200,
  );
  assert.match(pluginInstructions(account.id), /reduced-motion/);
  assert.equal(pluginInstructions(account.id, []), '');
  const stream = await request(client, '/plan-events');
  const reader = stream.body!.pipeThrough(new TextDecoderStream()).getReader();
  assert.match((await reader.read()).value!, /"plan":"free"/);
  run("UPDATE users SET plan='studio' WHERE id=?", account.id);
  assert.match((await reader.read()).value!, /"plan":"studio"/);
  await reader.cancel();
  assert.equal((await (await request(client, '/session')).json()).user.plan, 'studio');
  await request(base, '/auth/logout', {});
  assert.equal((await request(client, '/projects')).status, 401);
  assert.equal((await (await request(client, '/desktop/status')).json()).linked, true);
  await request(client, '/auth/logout', {});
  assert.equal((await (await request(client, '/desktop/status')).json()).linked, false);
});

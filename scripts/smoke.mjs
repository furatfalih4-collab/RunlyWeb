import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer } from 'node:net';
import assert from 'node:assert/strict';
const folder = await mkdtemp(join(tmpdir(), 'runly-smoke-'));
const port = await new Promise((resolvePort, reject) => {
  const probe = createServer();
  probe.on('error', reject);
  probe.listen(0, '127.0.0.1', () => {
    const port = probe.address().port;
    probe.close(() => resolvePort(port));
  });
});
const child = spawn(process.execPath, ['dist/server/index.js'], {
  env: {
    ...process.env,
    NODE_ENV: 'test',
    LOCAL_MODE: 'true',
    PORT: String(port),
    DATABASE_PATH: join(folder, 'runly.db'),
    MEDIA_PATH: join(folder, 'media'),
  },
  stdio: ['ignore', 'pipe', 'pipe'],
  windowsHide: true,
});
let logs = '';
child.stdout.on('data', (chunk) => (logs += chunk));
child.stderr.on('data', (chunk) => (logs += chunk));
const exited = new Promise((resolveExit) => child.once('exit', resolveExit));
const origin = 'http://127.0.0.1:' + port;
try {
  let ready = false;
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null) throw new Error('Built server exited: ' + logs);
    try {
      ready = (await fetch(origin + '/api/health')).ok;
    } catch {
      /* The server may still be starting. */
    }
    if (ready) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.ok(ready, 'Built server did not start: ' + logs);
  const html = await (await fetch(origin)).text();
  assert.match(html, /Runly/);
  const asset = html.match(/src="([^"]+\.js)"/)[1];
  assert.equal((await fetch(origin + asset)).status, 200);
  const project = await (
    await fetch(origin + '/api/projects', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Runtime smoke check', kind: 'app', templateId: 'dashboard' }),
    })
  ).json();
  assert.ok(project.id, 'Project creation failed');
  const files = await (await fetch(origin + '/api/projects/' + project.id + '/files')).json();
  assert.equal(files[0].path, 'index.html');
  const preview = await fetch(origin + '/api/projects/' + project.id + '/preview');
  assert.equal(preview.status, 200);
  assert.match(preview.headers.get('content-security-policy'), /sandbox allow-scripts/);
  const config = await (await fetch(origin + '/api/config')).json();
  assert.equal(config.providers, undefined);
  const chat = await (
    await fetch(origin + '/api/chats', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ projectId: project.id, name: 'Runtime conversation' }),
    })
  ).json();
  assert.ok(chat.id);
  assert.equal((await fetch(origin + '/api/chats/' + chat.id + '/messages')).status, 200);
  const publicConfig = await (await fetch(origin + '/api/public/config')).json();
  assert.equal(publicConfig.operationCredits.agent, config.operationCredits.agent);
  const session = await (await fetch(origin + '/api/session')).json();
  assert.equal(session.user.id, 'local');
  console.log(
    'Production artifact smoke check passed: startup, static assets, API, SQLite persistence, template source, sandboxed preview, chat persistence, and server-only configuration.',
  );
} finally {
  child.kill();
  await exited;
  const absolute = resolve(folder);
  assert.ok(
    absolute.startsWith(
      resolve(tmpdir()) + (process.platform === 'win32' ? '\\' : '/') + 'runly-smoke-',
    ),
  );
  await rm(absolute, { recursive: true, force: true });
}

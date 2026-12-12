import { once } from 'node:events';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

const db = await PGlite.create();
const socket = new PGLiteSocketServer({ db, host: '127.0.0.1', port: 0 });
try {
  await socket.start();
  const child = spawn(process.execPath, ['scripts/smoke.mjs'], {
    env: {
      ...process.env,
      RUNLY_SMOKE_DATABASE_URL: `postgresql://postgres@${socket.getServerConn()}/postgres`,
    },
    stdio: 'inherit',
  });
  const [exitCode] = await once(child, 'close');
  assert.equal(exitCode, 0);
  const users = await db.query('SELECT email FROM runly_app.users');
  assert.deepEqual(users.rows, [{ email: 'smoke@example.test' }]);
  const projects = await db.query('SELECT name FROM runly_app.projects');
  assert.deepEqual(projects.rows, [{ name: 'Runtime smoke check' }]);
} finally {
  await socket.stop();
  await db.close();
}

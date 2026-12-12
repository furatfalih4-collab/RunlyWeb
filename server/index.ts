import 'dotenv/config';
import { app } from './app.js';
import { localMode } from './auth.js';
import { db } from './db.js';
import { startWorker } from './jobs.js';
const port = Number(process.env.PORT || 3001);
if (process.env.NODE_ENV === 'production' && !process.env.APP_ORIGIN?.startsWith('https://'))
  throw new Error('Production requires an HTTPS APP_ORIGIN');
import { startContentWorker } from './connections.js';
import { shutdownTelemetry } from './telemetry.js';
import { startWelcomeWorker } from './welcome.js';
const stopContent = startContentWorker();
const stopWorker = startWorker();
const stopWelcome = startWelcomeWorker();
const server = app.listen(port, localMode ? '127.0.0.1' : process.env.HOST || '0.0.0.0', () =>
  console.log(
    `Runly API listening on http://127.0.0.1:${port}${localMode ? ' (local workspace)' : ''}`,
  ),
);
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, () => {
    stopWorker();
    stopContent();
    const closed = new Promise<void>((resolve) => server.close(() => resolve()));
    void Promise.all([closed, Promise.resolve(stopWelcome()).then(shutdownTelemetry)]).then(() => {
      db.close();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 15000).unref();
  });

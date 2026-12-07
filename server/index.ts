import 'dotenv/config';
import { app } from './app.js';
import { localMode } from './auth.js';
import { startWorker } from './jobs.js';
const port = Number(process.env.PORT || 3001);
if (process.env.NODE_ENV === 'production' && !process.env.APP_ORIGIN?.startsWith('https://'))
  throw new Error('Production requires an HTTPS APP_ORIGIN');
const stopWorker = startWorker();
const server = app.listen(port, localMode ? '127.0.0.1' : '0.0.0.0', () =>
  console.log(
    `Runly API listening on http://127.0.0.1:${port}${localMode ? ' (local workspace)' : ''}`,
  ),
);
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, () => {
    stopWorker();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 10000).unref();
  });

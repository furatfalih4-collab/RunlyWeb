import 'dotenv/config';

if (process.env.NODE_ENV === 'production' && !process.env.APP_ORIGIN?.startsWith('https://'))
  throw new Error('Production requires an HTTPS APP_ORIGIN');

// Load environment configuration before the runtime imports and opens the database.
await import('./runtime.js');

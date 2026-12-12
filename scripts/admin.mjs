import 'dotenv/config';
import { DatabaseSync } from 'node:sqlite';
import pg from 'pg';

const email = process.argv[2]?.trim().toLowerCase();
if (!email || !email.includes('@'))
  throw new Error('Usage: npm run admin -- existing-account@example.com');

let changed;
if (process.env.DATABASE_URL?.trim()) {
  const client = new pg.Client({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 8000,
  });
  try {
    await client.connect();
    const result = await client.query(
      "UPDATE runly_app.users SET role='admin' WHERE email=$1 RETURNING email",
      [email],
    );
    changed = result.rowCount;
  } finally {
    await client.end();
  }
} else {
  const db = new DatabaseSync(process.env.DATABASE_PATH || './data/runly.db');
  try {
    changed = db.prepare("UPDATE users SET role='admin' WHERE email=?").run(email).changes;
  } finally {
    db.close();
  }
}
if (!changed) throw new Error('Register this account before granting administrator access');
console.log('Administrator access granted to ' + email);

import 'dotenv/config';
import { DatabaseSync } from 'node:sqlite';
const email = process.argv[2]?.trim().toLowerCase();
if (!email || !email.includes('@'))
  throw new Error('Usage: npm run admin -- existing-account@example.com');
const db = new DatabaseSync(process.env.DATABASE_PATH || './data/runly.db', { open: true });
try {
  const user = db.prepare('SELECT id,email FROM users WHERE email=?').get(email);
  if (!user) throw new Error('Register this account before granting administrator access');
  db.prepare('UPDATE users SET role=? WHERE id=?').run('admin', user.id);
  console.log('Administrator access granted to ' + user.email);
} finally {
  db.close();
}

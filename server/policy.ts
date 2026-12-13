import { one, run } from './db.js';
import { z } from 'zod';
export const policySchema = z.strictObject({
  maintenance: z.boolean(),
  registration: z.boolean(),
  builds: z.boolean(),
  media: z.boolean(),
  announcement: z.string().trim().max(240),
  dailyLimit: z.number().int().min(0).max(100000000),
});
export function setting<T>(name: string, fallback: T): T {
  const row = one('SELECT value FROM platform_settings WHERE name=?', name);
  return row ? JSON.parse(row.value) : fallback;
}
export function put(name: string, value: unknown) {
  run(
    'INSERT INTO platform_settings VALUES(?,?) ON CONFLICT(name) DO UPDATE SET value=excluded.value',
    name,
    JSON.stringify(value),
  );
}
export function policy() {
  return setting('policy', {
    maintenance: false,
    registration: true,
    builds: true,
    media: true,
    announcement: '',
    dailyLimit: Number(process.env.DAILY_CREDIT_LIMIT || 10000),
  });
}
export function credential(key: string) {
  return process.env[key]?.trim() || undefined;
}
export function fail(message: string, status = 400): never {
  throw Object.assign(new Error(message), { status });
}

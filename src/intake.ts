export type BuildIntent = { requestId: string; prompt: string; kind: 'app' | 'automation' };
const key = 'runly.pending-build';
export function saveIntent(storage: Pick<Storage, 'setItem'>, intent: BuildIntent) {
  storage.setItem(key, JSON.stringify(intent));
}
export function readIntent(storage: Pick<Storage, 'getItem' | 'removeItem'>): BuildIntent | null {
  try {
    const value = JSON.parse(storage.getItem(key) || 'null');
    if (
      value &&
      typeof value.requestId === 'string' &&
      /^[0-9a-f-]{36}$/i.test(value.requestId) &&
      typeof value.prompt === 'string' &&
      value.prompt.trim() &&
      value.prompt.length <= 4000 &&
      ['app', 'automation'].includes(value.kind)
    )
      return value;
  } catch {
    /* An unavailable or stale browser draft must not block sign-in. */
  }
  return null;
}
export function clearIntent(storage: Pick<Storage, 'removeItem'>) {
  storage.removeItem(key);
}

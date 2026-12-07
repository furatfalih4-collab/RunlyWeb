import { test } from 'node:test';
import assert from 'node:assert/strict';
import { saveIntent, readIntent, clearIntent, type BuildIntent } from '../src/intake.js';
function storage() {
  const values = new Map<string, string>();
  return {
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    getItem: (key: string) => values.get(key) || null,
    removeItem: (key: string) => {
      values.delete(key);
    },
  };
}
test('the original prompt, project kind, and stable request ID survive the auth handoff', () => {
  const draft: BuildIntent = {
    requestId: 'd2108fdc-4461-43b4-8248-420aafce3c1c',
    prompt: 'Build a booking app\nKeep my exact brief.',
    kind: 'app',
  };
  const browserStorage = storage();
  saveIntent(browserStorage, draft);
  assert.deepEqual(readIntent(browserStorage), draft);
  assert.deepEqual(readIntent(browserStorage), draft);
  clearIntent(browserStorage);
  assert.equal(readIntent(browserStorage), null);
});
test('invalid and old browser drafts cannot start a project', () => {
  const browserStorage = storage();
  for (const value of [
    'not-json',
    'null',
    '{}',
    '{"requestId":"bad","prompt":"test","kind":"app"}',
  ]) {
    browserStorage.setItem('runly.pending-build', value);
    assert.equal(readIntent(browserStorage), null);
  }
});
test('oversized and empty prompt drafts are rejected', () => {
  const browserStorage = storage();
  for (const prompt of ['', '   ', 'x'.repeat(4001)]) {
    saveIntent(browserStorage, {
      requestId: 'd2108fdc-4461-43b4-8248-420aafce3c1c',
      prompt,
      kind: 'automation',
    });
    assert.equal(readIntent(browserStorage), null);
  }
});

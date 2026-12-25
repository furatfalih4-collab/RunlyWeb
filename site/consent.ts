import { useSyncExternalStore } from 'react';

/**
 * Cookies. The necessary ones keep people signed in and remember this choice.
 * Everything else the site remembers asks `remember` first.
 */
export type Consent = 'necessary' | 'all';
const cookie = 'runly_consent';
const days = 180;
/** What "preferences" covers. Cleared when someone says no. */
export const preferenceKeys = ['runly-theme'] as const;
type PreferenceKey = (typeof preferenceKeys)[number];
const listeners = new Set<() => void>();
let reopened = false;
/** Choices made on this page view. They are only written down once someone allows it. */
const kept = new Map<PreferenceKey, string>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** Holds the choice for this visit when the browser refuses cookies, as embedded pages often do. */
let chosen: Consent | null = null;

function fromCookie(): Consent | null {
  try {
    const value = document.cookie
      .split('; ')
      .find((item) => item.startsWith(cookie + '='))
      ?.slice(cookie.length + 1);
    return value === 'all' || value === 'necessary' ? value : null;
  } catch {
    return null;
  }
}
/** Browsers drop cookies inside another site's page. The choice is kept here instead, as long. */
function fromStorage(): Consent | null {
  try {
    const [value, until] = (localStorage.getItem(cookie) ?? '').split('.');
    return (value === 'all' || value === 'necessary') && Number(until) > Date.now() ? value : null;
  } catch {
    return null;
  }
}
export function consent(): Consent | null {
  if (typeof document === 'undefined') return null;
  return fromCookie() ?? fromStorage() ?? chosen;
}
export function setConsent(choice: Consent) {
  chosen = choice;
  const secure = location.protocol === 'https:' ? '; Secure' : '';
  try {
    document.cookie = `${cookie}=${choice}; Path=/; Max-Age=${days * 86_400}; SameSite=Lax${secure}`;
  } catch {
    /* Checked below. */
  }
  try {
    if (fromCookie() === choice) localStorage.removeItem(cookie);
    else localStorage.setItem(cookie, choice + '.' + (Date.now() + days * 86_400_000));
  } catch {
    /* The choice still holds for this visit. */
  }
  reopened = false;
  for (const key of preferenceKeys) {
    const value = kept.get(key);
    if (choice === 'necessary') forget(key);
    else if (value !== undefined) remember(key, value);
  }
  for (const listener of listeners) listener();
}
/** Brings the choice back, from "Cookie settings". */
export function reopenConsent() {
  reopened = true;
  for (const listener of listeners) listener();
}
export function useConsent() {
  const choice = useSyncExternalStore(subscribe, consent, () => 'necessary' as const);
  const asking = useSyncExternalStore(
    subscribe,
    () => reopened || consent() === null,
    () => false,
  );
  return { choice, asking };
}

export function remember(key: PreferenceKey, value: string) {
  kept.set(key, value);
  if (consent() !== 'all') return;
  try {
    localStorage.setItem(key, value);
  } catch {
    /* Storage can be blocked. The choice still applies to this visit. */
  }
}
export function forget(key: PreferenceKey) {
  kept.delete(key);
  try {
    localStorage.removeItem(key);
  } catch {
    /* Nothing was stored. */
  }
}
export function recall(key: PreferenceKey) {
  try {
    return kept.get(key) ?? localStorage.getItem(key);
  } catch {
    return kept.get(key) ?? null;
  }
}

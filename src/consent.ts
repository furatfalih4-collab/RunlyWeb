import { useSyncExternalStore } from 'react';
import { preferenceCookie } from '../shared/access';
export type Preference = 'essential' | 'optional';
export function preference(): Preference | null {
  const stored = document.cookie
    .split('; ')
    .find((c) => c.startsWith(preferenceCookie + '='))
    ?.split('=')[1];
  return stored === 'essential' || stored === 'optional' ? stored : null;
}
function subscribe(listener: () => void) {
  window.addEventListener('runly:consent', listener);
  window.addEventListener('focus', listener);
  return () => {
    window.removeEventListener('runly:consent', listener);
    window.removeEventListener('focus', listener);
  };
}
export function useConsent() {
  return useSyncExternalStore(subscribe, preference);
}
export function savePreference(choice: Preference) {
  document.cookie =
    preferenceCookie +
    '=' +
    choice +
    '; Path=/; SameSite=Lax; Max-Age=15552000' +
    (location.protocol === 'https:' ? '; Secure' : '');
  if (preference() !== choice)
    throw Error('Your browser blocked the preference cookie. Optional cookies will stay off.');
  window.dispatchEvent(new Event('runly:consent'));
}

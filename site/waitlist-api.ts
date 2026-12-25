import type { Waitlist } from './waitlist-types';

export * from './waitlist-types';

/** Where invite links lead. Fixed, so a link copied from a preview still opens the real site. */
export const siteOrigin = () =>
  import.meta.env.DEV
    ? location.origin
    : String(import.meta.env.VITE_SITE_URL || 'https://runly-ai.xyz').replace(/\/+$/, '');

/** The invite someone opened the site with. Kept for the visit, so reading the blog first is fine. */
export const arrivedWith =
  typeof location === 'undefined'
    ? ''
    : (new URLSearchParams(location.search).get('invite')?.slice(0, 40) ?? '');

// Production always checks RunlyServer. Only a local fixture can replace it.
let provided: Waitlist | null = null;
let connecting: Promise<Waitlist> | null = null;
export function provideWaitlist(waitlist: Waitlist) {
  provided = waitlist;
}
export const waitlistConfigured = () =>
  provided !== null ||
  import.meta.env.MODE === 'production' ||
  import.meta.env.MODE === 'waitlist-server';

export function connectWaitlist() {
  if (provided) return Promise.resolve(provided);
  connecting ??= import('./waitlist-server').then(({ serverWaitlist }) => serverWaitlist());
  return connecting;
}

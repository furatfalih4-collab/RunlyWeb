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

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
let provided: Waitlist | null = null;
let connecting: Promise<Waitlist> | null = null;

/** Local mode and tests hand in a stand-in here before the page renders. */
export function provideWaitlist(waitlist: Waitlist) {
  provided = waitlist;
}
/** With no Supabase project in the build there is no waitlist, and the site is open. */
export const waitlistConfigured = () => provided !== null || Boolean(url && key);

export function connectWaitlist() {
  if (provided) return Promise.resolve(provided);
  connecting ??= import('./waitlist-supabase')
    .then((module) => module.supabaseWaitlist(url!, key!))
    .catch((error) => {
      connecting = null;
      throw error;
    });
  return connecting;
}

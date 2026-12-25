import type { Waitlist } from './waitlist-types';

export * from './waitlist-types';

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

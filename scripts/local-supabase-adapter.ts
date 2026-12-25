import { createClient, isAuthError, type PostgrestError } from '@supabase/supabase-js';
import {
  WaitlistError,
  type Waitlist,
  type WaitlistMe,
  type WaitlistOverview,
  type WaitlistPerson,
  type WaitlistState,
} from '../site/waitlist-types';

type StateRow = { active: boolean; joined: number; access_revision: number };
const fromRow = (row: StateRow): WaitlistState => ({
  active: row.active,
  joined: row.joined,
  revision: row.access_revision,
});
const offline = 'Couldn’t connect. Check your connection and try again.';

/** Rules in the database explain themselves with these codes. Anything else stays general. */
function explain(error: PostgrestError) {
  return new WaitlistError(
    error.code === '22023' || error.code === '42501' ? error.message : offline,
  );
}
function explainSignIn(error: unknown) {
  if (!isAuthError(error)) return new WaitlistError(offline);
  if (error.status === 429)
    return new WaitlistError('Too many tries. Wait a minute, then try again.');
  if (error.code === 'otp_expired')
    return new WaitlistError('That code is wrong or has expired. Check it or send a new one.');
  if (error.code === 'email_address_invalid' || error.code === 'validation_failed')
    return new WaitlistError('Check the email address and try again.');
  return new WaitlistError('We couldn’t send a code right now. Try again in a few minutes.');
}

export function supabaseWaitlist(url: string, key: string): Waitlist {
  if (!['127.0.0.1', 'localhost'].includes(new URL(url).hostname))
    throw new Error('The database fixture is for local Supabase tests only.');
  const client = createClient(url, key, {
    auth: { storageKey: 'runly-waitlist', persistSession: true, detectSessionInUrl: true },
  });
  async function call<T>(name: string, values?: Record<string, unknown>) {
    const { data, error } = await client.rpc(name, values);
    if (error) throw explain(error);
    return data as T;
  }
  return {
    async state() {
      const { data, error } = await client
        .from('waitlist_state')
        .select('active,joined,access_revision')
        .single();
      if (error) throw new WaitlistError(offline);
      return fromRow(data as StateRow);
    },
    watch(changed) {
      const channel = client
        .channel('waitlist')
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'waitlist_state' },
          ({ new: row }) => changed(fromRow(row as StateRow)),
        )
        .subscribe((status) => {
          if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED')
            changed(null);
        });
      return () => void client.removeChannel(channel);
    },
    signedIn: async () => (await client.auth.getSession()).data.session !== null,
    async sendCode(email, name, invite) {
      const { error } = await client.auth.signInWithOtp({
        email,
        options: {
          // Anyone gets a code, so the answer never reveals who is on the list.
          // Without a waitlist entry or an admin's address it opens nothing.
          shouldCreateUser: true,
          data: name ? { waitlist_name: name, waitlist_invite: invite } : undefined,
          emailRedirectTo: location.origin + '/',
        },
      });
      if (error) throw explainSignIn(error);
    },
    async checkCode(email, code) {
      const { error } = await client.auth.verifyOtp({ email, token: code, type: 'email' });
      if (error) throw explainSignIn(error);
    },
    async signOut() {
      await client.auth.signOut({ scope: 'local' });
    },
    me: () => call<WaitlistMe>('waitlist_me'),
    async pending() {
      const { data } = await client.auth.getSession();
      const { waitlist_name: name, waitlist_invite: invite } = (data.session?.user.user_metadata ??
        {}) as Record<string, unknown>;
      return {
        name: typeof name === 'string' ? name : '',
        invite: typeof invite === 'string' ? invite : '',
      };
    },
    join: (name, version, invite) =>
      call<WaitlistMe>('waitlist_join', { display_name: name, agreed_version: version, invite }),
    rename: (name) => call<WaitlistMe>('waitlist_rename', { display_name: name }),
    leave: () => call('waitlist_leave'),
    overview: () => call<WaitlistOverview>('waitlist_admin_overview'),
    people: (find, show, skip) =>
      call<{ total: number; people: WaitlistPerson[] }>('waitlist_admin_people', {
        find,
        show,
        skip,
      }),
    setAccess: (numbers, approve) => call<number>('waitlist_admin_access', { numbers, approve }),
    letInNext: (amount) => call<number>('waitlist_admin_next', { amount }),
    setActive: (active, sendLaunch) =>
      call('waitlist_admin_switch', { turn_on: active, send_launch: sendLaunch }),
    retryMail: () => call('waitlist_admin_retry_mail'),
    async deliver() {
      const { data, error } = await client.functions.invoke('waitlist-mail', { method: 'POST' });
      if (error) throw new WaitlistError('Emails couldn’t be sent. They stay queued.');
      if (data.problem) throw new WaitlistError('Some emails couldn’t be sent. They stay queued.');
      return data as { sent: number; more: boolean };
    },
  };
}

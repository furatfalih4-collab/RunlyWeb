import { WaitlistError, type Waitlist, type WaitlistState } from './waitlist-types';

const messages: Record<string, string> = {
  slow_down: 'Too many tries. Wait a minute, then try again.',
  email: 'Check the email address and try again.',
  invalid: 'Check your details and try again.',
  denied: 'You don’t have permission to do that.',
  session: 'Your session expired. Sign in again.',
  code: 'That code is wrong or has expired. Check it or send a new one.',
};
const offline = 'Couldn’t connect. Check your connection and try again.';

async function call<T>(action: string, args: Record<string, unknown> = {}): Promise<T> {
  const response = await fetch('/v1/waitlist', {
    method: 'POST',
    credentials: 'same-origin',
    mode: 'same-origin',
    redirect: 'error',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json', 'X-Runly-Request': 'waitlist' },
    body: JSON.stringify({ action, ...args }),
    signal: AbortSignal.timeout(16000),
  }).catch(() => null);
  if (!response || !response.headers.get('content-type')?.includes('application/json'))
    throw new WaitlistError(offline);
  const data = await response.json();
  if (!response.ok) throw new WaitlistError(messages[data?.error] ?? offline);
  return data as T;
}

export function serverWaitlist(): Waitlist {
  // Retire credentials left in browsers by the previous client. Never forward them.
  try {
    localStorage.removeItem('runly-waitlist');
    localStorage.removeItem('runly-waitlist-code-verifier');
  } catch {
    /* Private browsing may disable storage. */
  }
  let signedIn = false;
  const state = async () => {
    const data = await call<WaitlistState & { signedIn: boolean }>('state');
    if (
      typeof data?.active !== 'boolean' ||
      typeof data.signedIn !== 'boolean' ||
      !Number.isSafeInteger(data.revision) ||
      !Number.isSafeInteger(data.joined)
    )
      throw new WaitlistError(offline);
    signedIn = data.signedIn;
    return data;
  };
  return {
    state,
    watch(changed, sessionChanged) {
      let disposed = false;
      let busy = false;
      const poll = async () => {
        if (document.hidden || busy || disposed) return;
        busy = true;
        const previous = signedIn;
        try {
          const data = await state();
          if (disposed) return;
          changed(data);
          if (previous !== signedIn) sessionChanged?.();
        } catch {
          if (!disposed) changed(null);
        } finally {
          busy = false;
        }
      };
      const timer = setInterval(poll, 5000);
      document.addEventListener('visibilitychange', poll);
      return () => {
        disposed = true;
        clearInterval(timer);
        document.removeEventListener('visibilitychange', poll);
      };
    },
    signedIn: async () => signedIn,
    sendCode: (email, name, invite) => call('sendCode', { email, name, invite }),
    async checkCode(email, code) {
      await call('checkCode', { email, code });
      signedIn = true;
    },
    async signOut() {
      await call('signOut');
      signedIn = false;
    },
    me: () => call('me'),
    pending: () => call('pending'),
    join: (name, version, invite) => call('join', { name, version, invite }),
    rename: (name) => call('rename', { name }),
    leave: () => call('leave'),
    overview: () => call('overview'),
    people: (find, show, skip) => call('people', { find, show, skip }),
    setAccess: (numbers, approve) => call('setAccess', { numbers, approve }),
    letInNext: (amount) => call('letInNext', { amount }),
    setActive: (active, send) => call('setActive', { active, send }),
    retryMail: () => call('retryMail'),
    deliver: () => call('deliver'),
  };
}

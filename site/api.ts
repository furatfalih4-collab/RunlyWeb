export type User = { id: string; email: string; name: string };
type Session = { access_token: string; user: User } | { csrf_token: string; user: User };
export type SessionCredential =
  { kind: 'bearer'; token: string } | { kind: 'browser'; csrf: string };
export type CreditBalances = {
  credits_available: number;
  credits_reserved: number;
  economy_credits_available?: number;
  paid_credits_available?: number;
};
export type Account = User & CreditBalances & { plan_id: string; role?: string };
export type Plan = {
  id: string;
  name: string;
  description: string;
  monthly_price_cents: number;
  currency: string;
  monthly_credits: number;
  features: string[];
};
export type UsageEntry = {
  id: string;
  kind: string;
  amount: number;
  reference: string;
  created_at: string;
};
export type Usage = CreditBalances & { entries: UsageEntry[] };
export type Release = {
  version: string;
  platform: string;
  architecture: string;
  url: string;
  sha256: string;
};
export type Device = { id: string; name: string; last_seen: string };
export type AdminAccount = User &
  CreditBalances & {
    role: string;
    plan_id: string;
    disabled: boolean;
    daily_limit_credits: number | null;
  };

// Configure only the public RunlyServer origin. Never bundle provider credentials.
const base = (import.meta.env.VITE_API_BASE || '').replace(/\/+$/, '');
const storageKey = 'runly.web.session.v1';
export const browserSessionMode = import.meta.env.MODE !== 'bearer-test';

export class ApiError extends Error {
  constructor(
    message: string,
    public status = 0,
    public code = 'request_failed',
  ) {
    super(message);
    this.name = 'ApiError';
  }
}
export function errorMessage(error: unknown) {
  return error instanceof ApiError ? error.message : 'Something went wrong. Please try again.';
}
function id() {
  return (
    globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
  );
}
export function loadCredential(): SessionCredential | null {
  try {
    if (typeof window === 'undefined') return null;
    if (browserSessionMode) {
      sessionStorage.removeItem(storageKey);
      return null;
    }
    const token = sessionStorage.getItem(storageKey);
    return token ? { kind: 'bearer', token } : null;
  } catch {
    return null;
  }
}
export function saveCredential(credential: SessionCredential | null) {
  try {
    if (!browserSessionMode && credential?.kind === 'bearer')
      sessionStorage.setItem(storageKey, credential.token);
    else sessionStorage.removeItem(storageKey);
  } catch {
    /* private mode can block sessionStorage; memory session still works */
  }
}
async function request<T>(
  path: string,
  options: {
    credential?: SessionCredential;
    browser?: boolean;
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    data?: unknown;
    signal?: AbortSignal;
    idempotencyKey?: string;
  } = {},
): Promise<T> {
  const method = options.method || 'GET';
  const headers = new Headers({ Accept: 'application/json' });
  if (options.credential?.kind === 'bearer')
    headers.set('Authorization', `Bearer ${options.credential.token}`);
  if (options.credential?.kind === 'browser') headers.set('X-Runly-CSRF', options.credential.csrf);
  if (options.data !== undefined) headers.set('Content-Type', 'application/json');
  // The client never retries mutation requests automatically.
  if (method !== 'GET') headers.set('Idempotency-Key', options.idempotencyKey ?? id());
  let response: Response;
  try {
    response = await fetch(`${base}${path}`, {
      method,
      headers,
      body: options.data === undefined ? undefined : JSON.stringify(options.data),
      signal: options.signal,
      credentials: options.browser || options.credential?.kind === 'browser' ? 'include' : 'omit',
      cache: 'no-store',
      redirect: 'error',
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ApiError(
      'Couldn’t connect. Check your connection and try again.',
    );
  }
  if (response.status === 204) return undefined as T;
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(
      typeof body?.error?.message === 'string'
        ? body.error.message
        : response.status === 401
          ? 'Your session has expired. Please sign in again.'
          : response.status >= 500
            ? 'We couldn’t complete that request. Please try again.'
            : 'The request could not be completed.',
      response.status,
      body?.error?.code,
    );
  }
  if (!body || typeof body !== 'object')
    throw new ApiError('The server returned an unexpected response.', response.status);
  return body as T;
}

function credentialFrom(session: Session): SessionCredential {
  if (
    browserSessionMode &&
    'csrf_token' in session &&
    typeof session.csrf_token === 'string' &&
    session.csrf_token
  ) {
    return { kind: 'browser', csrf: session.csrf_token };
  }
  if (
    !browserSessionMode &&
    'access_token' in session &&
    typeof session.access_token === 'string' &&
    session.access_token
  ) {
    return { kind: 'bearer', token: session.access_token };
  }
  throw new ApiError('The server did not establish the expected session.');
}

const authPath = browserSessionMode ? '/v1/auth/browser' : '/v1/auth';
export const api = {
  login: async (email: string, password: string) =>
    credentialFrom(
      await request<Session>(`${authPath}/login`, {
        browser: browserSessionMode,
        method: 'POST',
        data: { email, password },
      }),
    ),
  register: async (name: string, email: string, password: string) =>
    credentialFrom(
      await request<Session>(`${authPath}/register`, {
        browser: browserSessionMode,
        method: 'POST',
        data: { name, email, password },
      }),
    ),
  browserSession: async (signal?: AbortSignal) =>
    credentialFrom(await request<Session>('/v1/auth/browser/session', { browser: true, signal })),
  logout: (credential: SessionCredential) =>
    request<void>(`${credential.kind === 'browser' ? '/v1/auth/browser' : '/v1/auth'}/logout`, {
      method: 'POST',
      credential,
    }),
  account: (credential: SessionCredential, signal?: AbortSignal) =>
    request<Account>('/v1/account', { credential, signal }),
  updateAccount: (credential: SessionCredential, name: string) =>
    request<Account>('/v1/account', { credential, method: 'PATCH', data: { name } }),
  changePassword: (credential: SessionCredential, current_password: string, new_password: string) =>
    request<void>('/v1/account/password', {
      credential,
      method: 'POST',
      data: { current_password, new_password },
    }),
  plans: (signal?: AbortSignal) => request<{ plans: Plan[] }>('/v1/plans', { signal }),
  usage: (credential: SessionCredential, signal?: AbortSignal) =>
    request<Usage>('/v1/usage', { credential, signal }),
  checkout: (credential: SessionCredential, plan_id: string, idempotencyKey: string) =>
    request<{ url: string }>('/v1/billing/checkout', {
      credential,
      method: 'POST',
      data: { plan_id },
      idempotencyKey,
    }),
  portal: (credential: SessionCredential) =>
    request<{ url: string }>('/v1/billing/portal', { credential, method: 'POST', data: {} }),
  releases: (signal?: AbortSignal) => request<{ releases: Release[] }>('/v1/downloads', { signal }),
  devices: (credential: SessionCredential, signal?: AbortSignal) =>
    request<{ devices: Device[] }>('/v1/devices', { credential, signal }),
  linkDevice: (credential: SessionCredential) =>
    request<{ code: string; expires_at: string }>('/v1/devices/link', {
      credential,
      method: 'POST',
      data: {},
    }),
  revokeDevice: (credential: SessionCredential, deviceId: string) =>
    request<void>(`/v1/devices/${encodeURIComponent(deviceId)}`, { credential, method: 'DELETE' }),
  adminAccounts: (credential: SessionCredential, signal?: AbortSignal) =>
    request<{ accounts: AdminAccount[] }>('/v1/admin/accounts', { credential, signal }),
  adminUpdateAccount: (
    credential: SessionCredential,
    userId: string,
    data: { disabled?: boolean; daily_limit_credits?: number | null; revoke_sessions?: boolean },
  ) =>
    request<void>(`/v1/admin/accounts/${encodeURIComponent(userId)}`, {
      credential,
      method: 'PATCH',
      data,
    }),
};

export function safeExternalUrl(raw: string): string {
  try {
    const url = new URL(raw);
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
    // In development only, permit local fixture URLs (not arbitrary HTTP origins).
    if (
      import.meta.env.DEV &&
      url.protocol === 'http:' &&
      ['localhost', '127.0.0.1'].includes(url.hostname)
    )
      return url.href;
  } catch {
    /* fall through */
  }
  throw new ApiError('The server returned an invalid or insecure URL.');
}
export function billingRedirect(raw: string) {
  const target = safeExternalUrl(raw);
  const url = new URL(target);
  const isStripe = url.hostname === 'checkout.stripe.com' || url.hostname === 'billing.stripe.com';
  const isLocalFixture = import.meta.env.DEV && ['localhost', '127.0.0.1'].includes(url.hostname);
  if (!isStripe && !isLocalFixture)
    throw new ApiError('The payment destination could not be verified.');
  window.location.assign(target);
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}
export async function api<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch('/api' + path, {
    credentials: 'same-origin',
    ...options,
    headers: { 'Content-Type': 'application/json', ...options.headers },
  });
  const data = await response
    .json()
    .catch(() => ({ error: 'The server returned an unreadable response' }));
  if (response.status === 401 && !path.startsWith('/auth/') && path !== '/me/password')
    window.dispatchEvent(new Event('runly:expired'));
  if (response.status === 403 && data.code === 'WAITLIST') window.location.replace('/');
  if (!response.ok) throw new ApiError(data.error || 'Request failed', response.status);
  return data;
}
export const post = <T = any>(path: string, body: unknown = {}) =>
  api<T>(path, { method: 'POST', body: JSON.stringify(body) });

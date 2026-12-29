// The HTTP side: the host's library and starting games. The library key is the host's only
// credential; in the demo it lives in this tab (sessionStorage), so a new tab starts fresh.

export class ApiError extends Error {
  constructor(public status: number, message: string, public errors?: Record<string, string[]>) {
    super(message);
  }
}

let config: { demo: boolean } | null = null;

export async function loadConfig(): Promise<{ demo: boolean }> {
  if (!config) {
    const response = await fetch('/v1/config');
    config = response.ok ? await response.json() : { demo: false };
  }
  return config!;
}

export const isDemo = () => config?.demo === true;

const store = () => (isDemo() ? sessionStorage : localStorage);
const KEY = 'quiz.library';

export function libraryExpiresAt(): string | null {
  return store().getItem(`${KEY}.expires`);
}

async function libraryKey(): Promise<string> {
  const known = store().getItem(KEY);
  if (known) return known;
  const response = await fetch('/v1/libraries', { method: 'POST' });
  if (!response.ok) throw await problem(response);
  const created = (await response.json()) as { key: string; expiresAt?: string };
  store().setItem(KEY, created.key);
  if (created.expiresAt) store().setItem(`${KEY}.expires`, created.expiresAt);
  return created.key;
}

async function problem(response: Response): Promise<ApiError> {
  try {
    const body = await response.json();
    const first = body.errors ? (Object.values(body.errors)[0] as string[] | undefined)?.[0] : undefined;
    return new ApiError(response.status, first ?? body.detail ?? body.title ?? response.statusText, body.errors);
  } catch {
    return new ApiError(response.status, response.statusText || 'Something went wrong.');
  }
}

export async function api<T>(path: string, init: RequestInit = {}, retried = false): Promise<T> {
  const key = await libraryKey();
  const response = await fetch(path, {
    ...init,
    headers: { 'X-Library-Key': key, ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...init.headers },
  });
  if (response.status === 401 && !retried) {
    // The library is gone (a demo visit that ended): start a new one.
    store().removeItem(KEY);
    store().removeItem(`${KEY}.expires`);
    return api(path, init, true);
  }
  if (!response.ok) throw await problem(response);
  return response.status === 204 ? (undefined as T) : ((await response.json()) as T);
}

export const json = (value: unknown) => JSON.stringify(value);

/** The host's key for a game they started, kept for this tab only. */
export const hostKeys = {
  get: (pin: string) => sessionStorage.getItem(`quiz.host.${pin}`),
  set: (pin: string, key: string) => sessionStorage.setItem(`quiz.host.${pin}`, key),
};

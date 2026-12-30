// The HTTP side: the host's library and starting games. The library key is the host's only
// credential; in the demo it lives in this tab (sessionStorage), so a new tab starts fresh.
export class ApiError extends Error {
    status;
    errors;
    constructor(status, message, errors) {
        super(message);
        this.status = status;
        this.errors = errors;
    }
}
let config = null;
export async function loadConfig() {
    if (!config) {
        const response = await fetch('/v1/config');
        config = response.ok ? await response.json() : { demo: false };
    }
    return config;
}
export const isDemo = () => config?.demo === true;
const store = () => (isDemo() ? sessionStorage : localStorage);
const KEY = 'quiz.library';
export function libraryExpiresAt() {
    return store().getItem(`${KEY}.expires`);
}
async function libraryKey() {
    const known = store().getItem(KEY);
    if (known)
        return known;
    const response = await fetch('/v1/libraries', { method: 'POST' });
    if (!response.ok)
        throw await problem(response);
    const created = (await response.json());
    store().setItem(KEY, created.key);
    if (created.expiresAt)
        store().setItem(`${KEY}.expires`, created.expiresAt);
    return created.key;
}
async function problem(response) {
    try {
        const body = await response.json();
        const first = body.errors ? Object.values(body.errors)[0]?.[0] : undefined;
        return new ApiError(response.status, first ?? body.detail ?? body.title ?? response.statusText, body.errors);
    }
    catch {
        return new ApiError(response.status, response.statusText || 'Something went wrong.');
    }
}
export async function api(path, init = {}, retried = false) {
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
    if (!response.ok)
        throw await problem(response);
    return response.status === 204 ? undefined : (await response.json());
}
export const json = (value) => JSON.stringify(value);
/** The host's key for a game they started, kept for this tab only. */
export const hostKeys = {
    get: (pin) => sessionStorage.getItem(`quiz.host.${pin}`),
    set: (pin, key) => sessionStorage.setItem(`quiz.host.${pin}`, key),
};

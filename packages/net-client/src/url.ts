export type UrlCheck = { ok: true; url: string } | { ok: false };

const LOCAL_HOSTS = ['localhost', '127.0.0.1'];

/** Accepts wss:// URLs, and ws:// only for localhost and 127.0.0.1. */
export function validateServerUrl(input: string): UrlCheck {
  try {
    const u = new URL(input);
    if (u.username !== '' || u.password !== '' || u.hash !== '') return { ok: false };
    if (u.protocol === 'wss:' && u.hostname !== '') return { ok: true, url: u.toString() };
    if (u.protocol === 'ws:' && LOCAL_HOSTS.includes(u.hostname)) return { ok: true, url: u.toString() };
    return { ok: false };
  } catch {
    return { ok: false };
  }
}
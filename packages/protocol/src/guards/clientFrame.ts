import { MAX_FRAME_BYTES, MAX_RAW_TEXT_CHARS, MAX_PERSONAL_MESSAGE_CHARS } from '../limits';
import type { ClientFrame, HelloAuth } from '../relay';
import { isBase64Url, isBool, isHandle, isMsgId, isObject, isOneOf, isStr, utf8Bytes } from './kit';

const STATUSES = ['online', 'busy'] as const;
const PM_MAX = MAX_PERSONAL_MESSAGE_CHARS * 2;

function parseAuth(a: unknown): HelloAuth | null {
  if (!isObject(a)) return null;
  if (a['kind'] === 'guest') return { kind: 'guest' };
  if (a['kind'] === 'key' && isHandle(a['handle']) && isBase64Url(a['publicKey'], 43) && isBase64Url(a['signature'], 86)) {
    return { kind: 'key', handle: a['handle'], publicKey: a['publicKey'], signature: a['signature'] };
  }
  return null;
}

function build(v: Record<string, unknown>): ClientFrame | null {
  switch (v['t']) {
    case 'hello': {
      const auth = parseAuth(v['auth']);
      const prefs = v['prefs'];
      if (v['v'] !== 1 || !auth || !isOneOf(v['client'], ['extension', 'web'] as const)) return null;
      if (!isOneOf(v['status'], STATUSES) || !isStr(v['pm'], 0, PM_MAX)) return null;
      if (!isObject(prefs) || !isBool(prefs['searchable']) || !isBool(prefs['allowNudges'])) return null;
      return {
        t: 'hello', v: 1, client: v['client'], auth, status: v['status'], pm: v['pm'],
        prefs: { searchable: prefs['searchable'], allowNudges: prefs['allowNudges'] },
      };
    }
    case 'status':
      return isOneOf(v['status'], STATUSES) && isStr(v['pm'], 0, PM_MAX)
        ? { t: 'status', status: v['status'], pm: v['pm'] }
        : null;
    case 'prefs':
      return isBool(v['searchable']) && isBool(v['allowNudges'])
        ? { t: 'prefs', searchable: v['searchable'], allowNudges: v['allowNudges'] }
        : null;
    case 'lobby_join':
    case 'lobby_leave':
    case 'ping':
      return { t: v['t'] };
    case 'lobby_say':
      return isMsgId(v['id']) && isStr(v['text'], 1, MAX_RAW_TEXT_CHARS)
        ? { t: 'lobby_say', id: v['id'], text: v['text'] }
        : null;
    case 'dm':
      return isMsgId(v['id']) && isHandle(v['to']) && isStr(v['text'], 1, MAX_RAW_TEXT_CHARS)
        ? { t: 'dm', id: v['id'], to: v['to'], text: v['text'] }
        : null;
    case 'nudge':
      return isMsgId(v['id']) && isHandle(v['to']) ? { t: 'nudge', id: v['id'], to: v['to'] } : null;
    case 'search':
      return isMsgId(v['id']) && isStr(v['query'], 2, 20) && /^[a-z0-9_]+$/.test(v['query'])
        ? { t: 'search', id: v['id'], query: v['query'] }
        : null;
    case 'contact_add':
      return isMsgId(v['id']) && isHandle(v['handle']) ? { t: 'contact_add', id: v['id'], handle: v['handle'] } : null;
    case 'contact_respond':
      return isHandle(v['handle']) && isBool(v['accept'])
        ? { t: 'contact_respond', handle: v['handle'], accept: v['accept'] }
        : null;
    case 'contact_remove':
    case 'block':
    case 'unblock':
      return isHandle(v['handle']) ? { t: v['t'], handle: v['handle'] } : null;
    default:
      return null;
  }
}

/** Parses one relay-bound frame. Returns null for anything invalid or over the byte cap. */
export function parseClientFrame(raw: string): ClientFrame | null {
  try {
    if (typeof raw !== 'string' || utf8Bytes(raw) > MAX_FRAME_BYTES) return null;
    const v: unknown = JSON.parse(raw);
    return isObject(v) ? build(v) : null;
  } catch {
    return null;
  }
}
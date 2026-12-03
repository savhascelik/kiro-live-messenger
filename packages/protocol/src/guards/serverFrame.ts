import { MAX_SERVER_FRAME_BYTES } from '../limits';
import type { ServerFrame } from '../relay';
import { isArrayOf, isBase64Url, isBool, isHandle, isMsgId, isNum, isObject, isOneOf, isStr, utf8Bytes } from './kit';
import { isChatMsg, isUserPresence } from './shared';

const HELLO_ERRORS = [
  'bad_version', 'bad_signature', 'handle_invalid', 'handle_reserved', 'handle_taken',
  'key_has_other_handle', 'too_many_connections', 'hello_timeout',
] as const;
const RELAY_ERRORS = [
  'bad_request', 'rate_limited', 'cooldown', 'empty', 'too_long', 'looks_like_code', 'not_found', 'offline',
  'busy', 'nudges_disabled', 'not_contact', 'not_in_lobby', 'guest_forbidden', 'contact_limit',
] as const;

const handles = (v: unknown) => isArrayOf(v, isHandle, 200);
const presences = (v: unknown, max: number) => isArrayOf(v, isUserPresence, max);

function build(v: Record<string, unknown>): ServerFrame | null {
  switch (v['t']) {
    case 'challenge':
      return v['v'] === 1 && isBase64Url(v['nonce'], 43) ? { t: 'challenge', v: 1, nonce: v['nonce'] } : null;
    case 'welcome':
      return isHandle(v['handle']) && isBool(v['guest']) && isNum(v['serverTime']) &&
        presences(v['contacts'], 200) && handles(v['requestsIn']) && handles(v['blocked'])
        ? {
            t: 'welcome', handle: v['handle'], guest: v['guest'], serverTime: v['serverTime'],
            contacts: v['contacts'], requestsIn: v['requestsIn'], blocked: v['blocked'],
          }
        : null;
    case 'hello_error':
      return isOneOf(v['code'], HELLO_ERRORS) ? { t: 'hello_error', code: v['code'] } : null;
    case 'presence':
      return isUserPresence(v['user']) ? { t: 'presence', user: v['user'] } : null;
    case 'contacts':
      return presences(v['contacts'], 200) && handles(v['requestsIn']) && handles(v['blocked'])
        ? { t: 'contacts', contacts: v['contacts'], requestsIn: v['requestsIn'], blocked: v['blocked'] }
        : null;
    case 'contact_request':
      return isHandle(v['from']) ? { t: 'contact_request', from: v['from'] } : null;
    case 'lobby_state':
      return presences(v['members'], 500) && isArrayOf(v['backlog'], isChatMsg, 30)
        ? { t: 'lobby_state', members: v['members'], backlog: v['backlog'] }
        : null;
    case 'lobby_member':
      return isUserPresence(v['user']) && isBool(v['joined'])
        ? { t: 'lobby_member', user: v['user'], joined: v['joined'] }
        : null;
    case 'lobby_msg':
    case 'dm_msg':
      return isChatMsg(v['msg']) ? { t: v['t'], msg: v['msg'] } : null;
    case 'nudge_in':
      return isHandle(v['from']) && isOneOf(v['via'], ['lobby', 'contact'] as const)
        ? { t: 'nudge_in', from: v['from'], via: v['via'] }
        : null;
    case 'search_results':
      return isMsgId(v['id']) && presences(v['results'], 20)
        ? { t: 'search_results', id: v['id'], results: v['results'] }
        : null;
    case 'ack':
      return isMsgId(v['id']) ? { t: 'ack', id: v['id'] } : null;
    case 'error': {
      const id = v['id'];
      const retry = v['retryAfterMs'];
      if (!(id === null || isMsgId(id)) || !isOneOf(v['code'], RELAY_ERRORS)) return null;
      if (!(retry === null || (isNum(retry) && retry >= 0))) return null;
      return { t: 'error', id, code: v['code'], retryAfterMs: retry };
    }
    case 'pong':
      return { t: 'pong' };
    default:
      return null;
  }
}

/** Parses one relay frame on the client side. Returns null for anything invalid or over 256 KB. */
export function parseServerFrame(raw: string): ServerFrame | null {
  try {
    if (typeof raw !== 'string' || utf8Bytes(raw) > MAX_SERVER_FRAME_BYTES) return null;
    const v: unknown = JSON.parse(raw);
    return isObject(v) ? build(v) : null;
  } catch {
    return null;
  }
}
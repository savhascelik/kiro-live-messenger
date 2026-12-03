import type { PresenceStatus } from './status';
import { AUTH_CONTEXT } from './limits';

export interface UserPresence {
  handle: string;
  status: 'online' | 'busy' | 'offline';
  pm: string;
  guest: boolean;
  allowNudges: boolean;
}
export interface ChatMsg {
  id: string;
  from: string;
  to: string | null; // null = lobby
  text: string;
  at: number;
}
export type HelloErrorCode =
  | 'bad_version'
  | 'bad_signature'
  | 'handle_invalid'
  | 'handle_reserved'
  | 'handle_taken'
  | 'key_has_other_handle'
  | 'too_many_connections'
  | 'hello_timeout';
export type RelayErrorCode =
  | 'bad_request'
  | 'rate_limited'
  | 'cooldown'
  | 'empty'
  | 'too_long'
  | 'looks_like_code'
  | 'not_found'
  | 'offline'
  | 'busy'
  | 'nudges_disabled'
  | 'not_contact'
  | 'not_in_lobby'
  | 'guest_forbidden'
  | 'contact_limit';

export type HelloAuth =
  | { kind: 'key'; handle: string; publicKey: string; signature: string }
  | { kind: 'guest' };

export type ClientFrame =
  | {
      t: 'hello';
      v: 1;
      client: 'extension' | 'web';
      auth: HelloAuth;
      status: PresenceStatus;
      pm: string;
      prefs: { searchable: boolean; allowNudges: boolean };
    }
  | { t: 'status'; status: PresenceStatus; pm: string }
  | { t: 'prefs'; searchable: boolean; allowNudges: boolean }
  | { t: 'lobby_join' }
  | { t: 'lobby_leave' }
  | { t: 'ping' }
  | { t: 'lobby_say'; id: string; text: string }
  | { t: 'dm'; id: string; to: string; text: string }
  | { t: 'nudge'; id: string; to: string }
  | { t: 'search'; id: string; query: string } // 2..20 chars of [a-z0-9_]
  | { t: 'contact_add'; id: string; handle: string }
  | { t: 'contact_respond'; handle: string; accept: boolean }
  | { t: 'contact_remove'; handle: string }
  | { t: 'block'; handle: string }
  | { t: 'unblock'; handle: string };

export type ServerFrame =
  | { t: 'challenge'; v: 1; nonce: string } // base64url of 32 random bytes
  | {
      t: 'welcome';
      handle: string;
      guest: boolean;
      serverTime: number;
      contacts: UserPresence[];
      requestsIn: string[];
      blocked: string[];
    }
  | { t: 'hello_error'; code: HelloErrorCode }
  | { t: 'presence'; user: UserPresence }
  | { t: 'contacts'; contacts: UserPresence[]; requestsIn: string[]; blocked: string[] }
  | { t: 'contact_request'; from: string }
  | { t: 'lobby_state'; members: UserPresence[]; backlog: ChatMsg[] }
  | { t: 'lobby_member'; user: UserPresence; joined: boolean }
  | { t: 'lobby_msg'; msg: ChatMsg }
  | { t: 'dm_msg'; msg: ChatMsg }
  | { t: 'nudge_in'; from: string; via: 'lobby' | 'contact' }
  | { t: 'search_results'; id: string; results: UserPresence[] }
  | { t: 'ack'; id: string }
  | { t: 'error'; id: string | null; code: RelayErrorCode; retryAfterMs: number | null }
  | { t: 'pong' };

export function authMessage(nonce: string, handle: string): string {
  return `${AUTH_CONTEXT}:${nonce}:${handle}`;
}
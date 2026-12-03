import type { NoticeCode } from '@kiro-live-messenger/protocol';

function seconds(ms: number | null): number {
  return Math.max(1, Math.ceil((ms ?? 1000) / 1000));
}

/** Human sentence for every notice code the host or relay can send. */
export function noticeText(code: NoticeCode, retryAfterMs: number | null): string {
  switch (code) {
    case 'cooldown':
      return `You can nudge them again in ${seconds(retryAfterMs)} s.`;
    case 'rate_limited':
      return `Slow down a little. Try again in ${seconds(retryAfterMs)} s.`;
    case 'bad_request':
      return 'That request was not accepted.';
    case 'empty':
      return 'Type a message first.';
    case 'too_long':
      return 'That message is too long.';
    case 'looks_like_code':
      return 'Messages that look like code are not sent.';
    case 'not_found':
      return 'That user was not found.';
    case 'offline':
      return 'That user is offline.';
    case 'busy':
      return 'That user is busy right now.';
    case 'nudges_disabled':
      return 'That user does not accept nudges.';
    case 'not_contact':
      return 'You can only message contacts directly.';
    case 'not_in_lobby':
      return 'Join the lounge first.';
    case 'guest_forbidden':
      return 'Guests can use the lounge only. Install the extension for contacts and direct messages.';
    case 'contact_limit':
      return 'Your contact list is full.';
    case 'bad_version':
      return 'This client is out of date.';
    case 'bad_signature':
      return 'Sign-in failed. Your identity could not be verified.';
    case 'handle_invalid':
    case 'invalid_handle':
      return 'Handles use 3 to 20 letters, digits or underscores.';
    case 'handle_reserved':
      return 'That handle is reserved.';
    case 'handle_taken':
      return 'That handle is already taken.';
    case 'key_has_other_handle':
      return 'This identity already owns another handle.';
    case 'too_many_connections':
      return 'Too many connections from this device.';
    case 'hello_timeout':
      return 'The server did not answer in time.';
    case 'network_disabled':
      return 'Network is off. Opt in to chat with other developers.';
    case 'consent_declined':
      return 'Network stays off.';
    case 'connection_lost':
      return 'Connection lost. Reconnecting...';
    case 'invalid_server_url':
      return 'The server address is not valid.';
    case 'install_failed':
      return 'Installing the hook failed.';
    case 'remove_failed':
      return 'Removing the hook failed.';
    case 'node_missing':
      return 'Node.js was not found, so the hook cannot run.';
    case 'untrusted_workspace':
      return 'Trust this workspace to install the hook.';
    case 'installed':
      return 'Hook installed.';
    case 'removed':
      return 'Hook removed.';
    case 'delivered':
      return 'Nudge sent.';
  }
}

export const NOTICE_MS = 4000;

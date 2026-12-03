import { sanitizeChatText } from '@kiro-live-messenger/protocol';
import type { ChatMsg } from '@kiro-live-messenger/protocol';
import { randomBytes } from 'node:crypto';
import type { Conn } from '../ws/connection';
import { blockedEither, mutual, recOf, sendAck, sendAll, sendError } from './state';
import type { HubContext, OnlineUser } from './state';

export function newMessageId(): string {
  return `m_${randomBytes(9).toString('base64url')}`;
}

/**
 * 1:1 message between mutually accepted contacts only. The text is sanitized again here
 * (links, code, secrets, paths, length), relayed in memory and never stored.
 */
export function directMessage(ctx: HubContext, u: OnlineUser, conn: Conn, id: string, to: string, text: string): void {
  if (to === u.handle) return sendError(conn, id, 'bad_request');
  if (!recOf(ctx, to)) return sendError(conn, id, 'not_found');
  if (blockedEither(ctx, u.handle, to)) return sendAck(conn, id);
  if (!mutual(ctx, u.handle, to)) return sendError(conn, id, 'not_contact');
  const take = u.chat.take();
  if (!take.ok) return sendError(conn, id, 'rate_limited', take.retryAfterMs);
  const clean = sanitizeChatText(text);
  if (!clean.ok) return sendError(conn, id, clean.reason);
  const target = ctx.users.get(to);
  if (!target) return sendError(conn, id, 'offline');
  const msg: ChatMsg = { id: newMessageId(), from: u.handle, to, text: clean.text, at: ctx.now() };
  sendAll(target, { t: 'dm_msg', msg });
  sendAll(u, { t: 'dm_msg', msg });
  sendAck(conn, id);
}

import { sanitizeChatText } from '@kiro-live-messenger/protocol';
import type { ChatMsg } from '@kiro-live-messenger/protocol';
import type { Conn } from '../ws/connection';
import { newMessageId } from './lobby';
import { blockedEither, mutual, recOf, sendAck, sendAll, sendError } from './state';
import type { HubContext, OnlineUser } from './state';

export function directMessage(ctx: HubContext, u: OnlineUser, conn: Conn, id: string, to: string, text: string): void {
  const target = ctx.users.get(to);
  if (u.guest || target?.guest) return sendError(conn, id, 'guest_forbidden');
  if (!recOf(ctx, to)) return sendError(conn, id, 'not_found');
  if (!mutual(ctx, u.handle, to)) return sendError(conn, id, 'not_contact');
  const take = u.chat.take();
  if (!take.ok) return sendError(conn, id, 'rate_limited', take.retryAfterMs);
  const clean = sanitizeChatText(text);
  if (!clean.ok) return sendError(conn, id, clean.reason);
  if (blockedEither(ctx, u.handle, to)) return sendAck(conn, id);
  if (!target) return sendError(conn, id, 'offline');
  const msg: ChatMsg = { id: newMessageId(), from: u.handle, to, text: clean.text, at: ctx.now() };
  sendAll(target, { t: 'dm_msg', msg });
  sendAll(u, { t: 'dm_msg', msg });
  sendAck(conn, id);
}
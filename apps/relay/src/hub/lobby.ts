import { LOBBY_BACKLOG, MAX_LOBBY_MEMBERS, sanitizeChatText } from '@kiro-live-messenger/protocol';
import type { ChatMsg } from '@kiro-live-messenger/protocol';
import { randomBytes } from 'node:crypto';
import type { Conn } from '../ws/connection';
import { lobbyMembers, presenceView } from './presence';
import { blockedEither, inLobby, sendAck, sendAll, sendError } from './state';
import type { HubContext, OnlineUser } from './state';

export function newMessageId(): string {
  return `m_${randomBytes(9).toString('base64url')}`;
}

function toLobbyMembers(ctx: HubContext, from: OnlineUser, frame: Parameters<typeof sendAll>[1], includeSelf: boolean): void {
  for (const m of lobbyMembers(ctx)) {
    if (m === from ? !includeSelf : blockedEither(ctx, from.handle, m.handle)) continue;
    for (const c of m.lobbyConns) c.send(frame);
  }
}

export function lobbyJoin(ctx: HubContext, u: OnlineUser, conn: Conn): void {
  const was = inLobby(u);
  if (!was && lobbyMembers(ctx).length >= MAX_LOBBY_MEMBERS) return sendError(conn, null, 'rate_limited', 60000);
  u.lobbyConns.add(conn);
  conn.send({
    t: 'lobby_state',
    members: lobbyMembers(ctx).filter((m) => m === u || !blockedEither(ctx, u.handle, m.handle)).map((m) => presenceView(ctx, m.handle)),
    backlog: ctx.backlog.filter((m) => !blockedEither(ctx, u.handle, m.from)),
  });
  if (!was) toLobbyMembers(ctx, u, { t: 'lobby_member', user: presenceView(ctx, u.handle), joined: true }, false);
}

export function lobbyLeave(ctx: HubContext, u: OnlineUser, conn: Conn, closing = false): void {
  if (!u.lobbyConns.delete(conn) || inLobby(u)) return;
  const view = presenceView(ctx, u.handle);
  const user = closing && u.connections.size <= 1 ? { ...view, status: 'offline' as const, pm: '' } : view;
  toLobbyMembers(ctx, u, { t: 'lobby_member', user, joined: false }, false);
}

export function lobbySay(ctx: HubContext, u: OnlineUser, conn: Conn, id: string, text: string): void {
  if (!u.lobbyConns.has(conn) && !inLobby(u)) return sendError(conn, id, 'not_in_lobby');
  const take = u.chat.take();
  if (!take.ok) return sendError(conn, id, 'rate_limited', take.retryAfterMs);
  const clean = sanitizeChatText(text);
  if (!clean.ok) return sendError(conn, id, clean.reason);
  const msg: ChatMsg = { id: newMessageId(), from: u.handle, to: null, text: clean.text, at: ctx.now() };
  ctx.backlog.push(msg);
  while (ctx.backlog.length > LOBBY_BACKLOG) ctx.backlog.shift();
  toLobbyMembers(ctx, u, { t: 'lobby_msg', msg }, true);
  sendAck(conn, id);
}
import type { Conn } from '../ws/connection';
import { blockedEither, inLobby, mutual, sendAck, sendAll, sendError } from './state';
import type { HubContext, OnlineUser } from './state';

export function nudge(ctx: HubContext, u: OnlineUser, conn: Conn, id: string, to: string): void {
  if (to === u.handle) return sendError(conn, id, 'bad_request');
  const target = ctx.users.get(to);
  if (!target) return sendError(conn, id, ctx.store.byHandle(to) ? 'offline' : 'not_found');
  const contacts = mutual(ctx, u.handle, to);
  if (!contacts && !(inLobby(u) && inLobby(target))) return sendError(conn, id, 'not_contact');
  if (blockedEither(ctx, u.handle, to) || !target.rec.allowNudges) return sendError(conn, id, 'nudges_disabled');
  if (target.status === 'busy') return sendError(conn, id, 'busy');
  const hit = ctx.nudgeCooldown.hit(`${u.handle}>${to}`);
  if (!hit.ok) return sendError(conn, id, 'cooldown', hit.retryAfterMs);
  sendAll(target, { t: 'nudge_in', from: u.handle, via: contacts ? 'contact' : 'lobby' });
  sendAck(conn, id);
}
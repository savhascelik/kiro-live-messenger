import type { Conn } from '../ws/connection';
import { blockedEither, mutual, sendAck, sendAll, sendError } from './state';
import type { HubContext, OnlineUser } from './state';

/** Nudges go only to mutual contacts who allow them, are not busy, and not more than once per 30 s. */
export function nudge(ctx: HubContext, u: OnlineUser, conn: Conn, id: string, to: string): void {
  if (to === u.handle) return sendError(conn, id, 'bad_request');
  if (!ctx.store.byHandle(to)) return sendError(conn, id, 'not_found');
  if (blockedEither(ctx, u.handle, to)) return sendError(conn, id, 'nudges_disabled');
  if (!mutual(ctx, u.handle, to)) return sendError(conn, id, 'not_contact');
  const target = ctx.users.get(to);
  if (!target) return sendError(conn, id, 'offline');
  if (!target.rec.allowNudges) return sendError(conn, id, 'nudges_disabled');
  if (target.status === 'busy') return sendError(conn, id, 'busy');
  const hit = ctx.nudgeCooldown.hit(`${u.handle}>${to}`);
  if (!hit.ok) return sendError(conn, id, 'cooldown', hit.retryAfterMs);
  sendAll(target, { t: 'nudge_in', from: u.handle });
  sendAck(conn, id);
}

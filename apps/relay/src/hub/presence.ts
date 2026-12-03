import type { UserPresence } from '@kiro-live-messenger/protocol';
import { sendDirectory } from './directory';
import { recOf, sendAll } from './state';
import type { HubContext, OnlineUser } from './state';

export function presenceView(ctx: HubContext, handle: string): UserPresence {
  const online = ctx.users.get(handle);
  if (online) return { handle, status: online.status, pm: online.pm, allowNudges: online.rec.allowNudges };
  return { handle, status: 'offline', pm: '', allowNudges: recOf(ctx, handle)?.allowNudges ?? false };
}

/** Sends presence to online mutual contacts only (and to the user's own connections). */
export function broadcastPresence(ctx: HubContext, u: OnlineUser): void {
  const view = presenceView(ctx, u.handle);
  for (const h of u.rec.contacts) {
    const other = ctx.users.get(h);
    if (other && other !== u && other.rec.contacts.includes(u.handle)) sendAll(other, { t: 'presence', user: view });
  }
  sendAll(u, { t: 'presence', user: view });
}

export function sendContacts(ctx: HubContext, handle: string): void {
  const u = ctx.users.get(handle);
  if (!u) return;
  sendAll(u, {
    t: 'contacts',
    contacts: u.rec.contacts.map((h) => presenceView(ctx, h)),
    requestsIn: u.rec.requestsIn,
    blocked: u.rec.blocked,
  });
  sendDirectory(ctx, handle);
}

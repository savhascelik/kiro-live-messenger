import type { UserPresence } from '@kiro-live-messenger/protocol';
import { inLobby, recOf, sendAll } from './state';
import type { HubContext, OnlineUser } from './state';

export function presenceView(ctx: HubContext, handle: string): UserPresence {
  const online = ctx.users.get(handle);
  if (online) {
    return { handle, status: online.status, pm: online.pm, guest: online.guest, allowNudges: online.rec.allowNudges };
  }
  return { handle, status: 'offline', pm: '', guest: false, allowNudges: recOf(ctx, handle)?.allowNudges ?? false };
}

export function lobbyMembers(ctx: HubContext): OnlineUser[] {
  return [...ctx.users.values()].filter(inLobby);
}

/** Sends presence to online mutual contacts and, when in the lobby, to lobby members not blocked either way. */
export function broadcastPresence(ctx: HubContext, u: OnlineUser): void {
  const view = presenceView(ctx, u.handle);
  const audience = new Set<OnlineUser>();
  for (const h of u.rec.contacts) {
    const other = ctx.users.get(h);
    if (other?.rec.contacts.includes(u.handle)) audience.add(other);
  }
  if (inLobby(u)) {
    for (const m of lobbyMembers(ctx)) {
      if (!m.rec.blocked.includes(u.handle) && !u.rec.blocked.includes(m.handle)) audience.add(m);
    }
  }
  audience.delete(u);
  for (const other of audience) sendAll(other, { t: 'presence', user: view });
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
}
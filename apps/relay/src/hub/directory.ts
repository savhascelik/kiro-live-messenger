import { MAX_DIRECTORY_USERS } from '@kiro-live-messenger/protocol';
import type { UserPresence } from '@kiro-live-messenger/protocol';
import { presenceView } from './presence';
import { sendAll } from './state';
import type { HubContext, OnlineUser } from './state';

/**
 * Builds the live Online Developers directory for one viewer: up to 40 online users who opted
 * into directory visibility, excluding the viewer, accepted contacts and blocked handles.
 */
export function directoryFor(ctx: HubContext, viewer: OnlineUser): UserPresence[] {
  const out: UserPresence[] = [];
  for (const u of ctx.users.values()) {
    if (!u.rec.searchable || u.handle === viewer.handle) continue;
    if (viewer.rec.contacts.includes(u.handle)) continue;
    if (viewer.rec.blocked.includes(u.handle) || u.rec.blocked.includes(viewer.handle)) continue;
    const view = presenceView(ctx, u.handle);
    if (view.status === 'offline') continue;
    out.push(view);
    if (out.length >= MAX_DIRECTORY_USERS) break;
  }
  return out;
}

export function sendDirectory(ctx: HubContext, handle: string): void {
  const u = ctx.users.get(handle);
  if (!u) return;
  sendAll(u, { t: 'directory', users: directoryFor(ctx, u) });
}

export function broadcastDirectory(ctx: HubContext): void {
  for (const u of ctx.users.values()) {
    sendAll(u, { t: 'directory', users: directoryFor(ctx, u) });
  }
}

export interface DirectoryScheduler {
  request(): void;
  dispose(): void;
}

/**
 * Coalesces directory broadcasts. Building every viewer's directory costs O(users^2), so a
 * client that flips its status many times a second must not trigger a full rebuild each time:
 * at most one broadcast runs per `everyMs` (leading edge now, one trailing run for the rest).
 * `everyMs <= 0` broadcasts immediately (unit tests).
 */
export function createDirectoryScheduler(ctx: HubContext, everyMs: number): DirectoryScheduler {
  let last = Number.NEGATIVE_INFINITY;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const run = (): void => {
    timer = null;
    last = ctx.now();
    broadcastDirectory(ctx);
  };
  return {
    request() {
      if (everyMs <= 0) return broadcastDirectory(ctx);
      if (timer !== null) return;
      const wait = last + everyMs - ctx.now();
      if (wait <= 0) return run();
      timer = setTimeout(run, wait);
      timer.unref?.();
    },
    dispose() {
      if (timer !== null) clearTimeout(timer);
      timer = null;
    },
  };
}

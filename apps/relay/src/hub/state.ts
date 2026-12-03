import type { CooldownMap, TokenBucket } from '@kiro-live-messenger/protocol';
import type { PresenceStatus, RelayErrorCode, ServerFrame } from '@kiro-live-messenger/protocol';
import type { Logger } from '../log';
import type { Store, UserRecord } from '../store/types';
import type { Conn } from '../ws/connection';

export interface OnlineUser {
  handle: string;
  /** The stored record. Every user signs in with a key, so every record is persisted. */
  rec: UserRecord;
  connections: Set<Conn>;
  status: PresenceStatus;
  pm: string;
  chat: TokenBucket;
  search: TokenBucket;
  contact: TokenBucket;
}

/**
 * Hub state. Messages are relayed in memory only: there is no public room, no backlog and
 * nothing about a message is ever written to disk.
 */
export interface HubContext {
  store: Store;
  now(): number;
  logger: Logger;
  users: Map<string, OnlineUser>;
  nudgeCooldown: CooldownMap;
  /** `sender>target` after a declined request, so a declined sender cannot spam new requests. */
  declined: CooldownMap;
}

export function recOf(ctx: HubContext, handle: string): UserRecord | undefined {
  return ctx.users.get(handle)?.rec ?? ctx.store.byHandle(handle);
}

/** Mutates a record and schedules persistence. */
export function mutate(ctx: HubContext, handle: string, fn: (r: UserRecord) => void): void {
  ctx.store.update(handle, fn);
}

export function blockedEither(ctx: HubContext, a: string, b: string): boolean {
  return Boolean(recOf(ctx, a)?.blocked.includes(b) || recOf(ctx, b)?.blocked.includes(a));
}

export function mutual(ctx: HubContext, a: string, b: string): boolean {
  return Boolean(recOf(ctx, a)?.contacts.includes(b) && recOf(ctx, b)?.contacts.includes(a));
}

export function sendAll(u: OnlineUser | undefined, frame: ServerFrame): void {
  if (u) for (const c of u.connections) c.send(frame);
}

export function sendError(conn: Conn, id: string | null, code: RelayErrorCode, retryAfterMs: number | null = null): void {
  conn.send({ t: 'error', id, code, retryAfterMs });
}

export function sendAck(conn: Conn, id: string): void {
  conn.send({ t: 'ack', id });
}

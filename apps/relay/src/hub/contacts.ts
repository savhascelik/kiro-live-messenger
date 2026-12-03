import { MAX_CONTACTS, MAX_SEARCH_RESULTS } from '@kiro-live-messenger/protocol';
import type { Conn } from '../ws/connection';
import { sendDirectory } from './directory';
import { presenceView, sendContacts } from './presence';
import { mutate, recOf, sendAck, sendAll, sendError } from './state';
import type { HubContext, OnlineUser } from './state';

const QUERY = /^[a-z0-9_]{2,20}$/;
const without = (list: string[], h: string) => list.filter((x) => x !== h);
const add = (list: string[], h: string) => (list.includes(h) ? list : [...list, h]);

function link(ctx: HubContext, a: string, b: string): void {
  mutate(ctx, a, (r) => {
    r.contacts = add(r.contacts, b);
    r.requestsIn = without(r.requestsIn, b);
  });
  mutate(ctx, b, (r) => {
    r.contacts = add(r.contacts, a);
    r.requestsIn = without(r.requestsIn, a);
  });
  sendContacts(ctx, a);
  sendContacts(ctx, b);
}

export function search(ctx: HubContext, u: OnlineUser, conn: Conn, id: string, query: string): void {
  if (!QUERY.test(query)) return sendError(conn, id, 'bad_request');
  const take = u.search.take();
  if (!take.ok) return sendError(conn, id, 'rate_limited', take.retryAfterMs);
  const results = ctx.store
    .searchable(query, MAX_SEARCH_RESULTS * 2)
    .filter((r) => r.handle !== u.handle && !r.blocked.includes(u.handle) && !u.rec.blocked.includes(r.handle))
    .slice(0, MAX_SEARCH_RESULTS)
    .map((r) => presenceView(ctx, r.handle));
  conn.send({ t: 'search_results', id, results });
}

/**
 * Sends a contact request. Blocked senders, repeat requests and requests within 24 h of a
 * decline are acknowledged silently and never reach the target, so the sender learns nothing.
 */
export function contactAdd(ctx: HubContext, u: OnlineUser, conn: Conn, id: string, handle: string): void {
  if (handle === u.handle) return sendError(conn, id, 'bad_request');
  const target = recOf(ctx, handle);
  if (!target) return sendError(conn, id, 'not_found');
  if (u.rec.blocked.includes(handle)) return sendError(conn, id, 'bad_request');
  const take = u.contact.take();
  if (!take.ok) return sendError(conn, id, 'rate_limited', take.retryAfterMs);
  if (u.rec.contacts.includes(handle) || target.blocked.includes(u.handle)) return sendAck(conn, id);
  if (u.rec.contacts.length >= MAX_CONTACTS || target.contacts.length >= MAX_CONTACTS) return sendError(conn, id, 'contact_limit');
  if (u.rec.requestsIn.includes(handle)) {
    link(ctx, u.handle, handle);
    return sendAck(conn, id);
  }
  if (target.requestsIn.includes(u.handle)) return sendAck(conn, id);
  if (ctx.declined.active(`${u.handle}>${handle}`)) return sendAck(conn, id);
  if (target.requestsIn.length >= MAX_CONTACTS) return sendAck(conn, id);
  mutate(ctx, handle, (r) => void (r.requestsIn = add(r.requestsIn, u.handle)));
  sendAll(ctx.users.get(handle), { t: 'contact_request', from: u.handle });
  sendAck(conn, id);
}

export function contactRespond(ctx: HubContext, u: OnlineUser, conn: Conn, handle: string, accept: boolean): void {
  if (!u.rec.requestsIn.includes(handle)) return sendError(conn, null, 'not_found');
  if (!accept) {
    ctx.declined.hit(`${handle}>${u.handle}`);
    mutate(ctx, u.handle, (r) => void (r.requestsIn = without(r.requestsIn, handle)));
    return sendContacts(ctx, u.handle);
  }
  const other = recOf(ctx, handle);
  if (!other) return sendError(conn, null, 'not_found');
  if (u.rec.contacts.length >= MAX_CONTACTS || other.contacts.length >= MAX_CONTACTS) return sendError(conn, null, 'contact_limit');
  link(ctx, u.handle, handle);
  sendAll(ctx.users.get(handle), { t: 'presence', user: presenceView(ctx, u.handle) });
  sendAll(u, { t: 'presence', user: presenceView(ctx, handle) });
}

export function contactRemove(ctx: HubContext, u: OnlineUser, handle: string): void {
  mutate(ctx, u.handle, (r) => void (r.contacts = without(r.contacts, handle)));
  mutate(ctx, handle, (r) => void (r.contacts = without(r.contacts, u.handle)));
  sendContacts(ctx, u.handle);
  sendContacts(ctx, handle);
}

/** Blocking drops the contact both ways and any pending request; the blocked user cannot request again. */
export function block(ctx: HubContext, u: OnlineUser, conn: Conn, handle: string): void {
  if (handle === u.handle) return sendError(conn, null, 'bad_request');
  if (!u.rec.blocked.includes(handle) && u.rec.blocked.length >= MAX_CONTACTS) return sendError(conn, null, 'contact_limit');
  mutate(ctx, u.handle, (r) => {
    r.blocked = add(r.blocked, handle);
    r.contacts = without(r.contacts, handle);
    r.requestsIn = without(r.requestsIn, handle);
  });
  mutate(ctx, handle, (r) => {
    r.contacts = without(r.contacts, u.handle);
    r.requestsIn = without(r.requestsIn, u.handle);
  });
  sendContacts(ctx, u.handle);
  sendContacts(ctx, handle);
}

export function unblock(ctx: HubContext, u: OnlineUser, handle: string): void {
  mutate(ctx, u.handle, (r) => void (r.blocked = without(r.blocked, handle)));
  sendContacts(ctx, u.handle);
  sendDirectory(ctx, handle);
}

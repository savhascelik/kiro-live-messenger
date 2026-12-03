import { describe, expect, it } from 'vitest';
import { FakeConn, NONCE, keyHello, makeHub, send, user } from './hub-helpers';

function befriend(hub: ReturnType<typeof makeHub>, a: FakeConn, aName: string, b: FakeConn, bName: string) {
  send(hub, a, { t: 'contact_add', id: 'r1', handle: bName });
  send(hub, b, { t: 'contact_respond', handle: aName, accept: true });
}

describe('hello', () => {
  it('binds handles to keys and limits connections per identity', () => {
    const hub = makeHub();
    const a = new FakeConn();
    expect(hub.hello(a, keyHello('alice'), NONCE)).toBe(true);
    const thief = new FakeConn();
    expect(hub.hello(thief, keyHello('alice'), NONCE)).toBe(false);
    expect(thief.of('hello_error')[0]?.code).toBe('handle_taken');
    expect(thief.closed).toBe(4000);
  });
  it('allows 4 connections per identity and refuses the fifth', () => {
    const hub = makeHub();
    const id = { ...keyHello('alice') };
    const conns = Array.from({ length: 5 }, () => new FakeConn());
    const results = conns.map((c) => hub.hello(c, id, NONCE));
    expect(results).toEqual([true, true, true, true, false]);
    expect(conns[4]?.of('hello_error')[0]?.code).toBe('too_many_connections');
  });
  it('lets browser clients sign in with their own key like the extension', () => {
    const hub = makeHub();
    const conn = new FakeConn();
    expect(hub.hello(conn, { ...keyHello('webby'), client: 'web' }, NONCE)).toBe(true);
    expect(conn.of('welcome')[0]).toMatchObject({ handle: 'webby' });
  });
});

describe('direct messages', () => {
  it('needs mutual contacts, delivers to both sides, drops silently when blocked', () => {
    const hub = makeHub();
    const a = user(hub, 'alice');
    const b = user(hub, 'bobby');
    send(hub, a, { t: 'dm', id: 'd0', to: 'bobby', text: 'hi' });
    expect(a.codes()).toEqual(['not_contact']);
    befriend(hub, a, 'alice', b, 'bobby');
    send(hub, a, { t: 'dm', id: 'd1', to: 'bobby', text: 'hi' });
    expect(b.of('dm_msg')[0]?.msg).toMatchObject({ from: 'alice', to: 'bobby', text: 'hi' });
    expect(a.of('dm_msg')).toHaveLength(1);
    send(hub, b, { t: 'block', handle: 'alice' });
    send(hub, a, { t: 'dm', id: 'd2', to: 'bobby', text: 'still there?' });
    expect(b.of('dm_msg')).toHaveLength(1);
  });
  it('refuses unknown targets and offline contacts, and never relays links', () => {
    const hub = makeHub();
    const a = user(hub, 'alice');
    const b = user(hub, 'bobby');
    befriend(hub, a, 'alice', b, 'bobby');
    send(hub, a, { t: 'dm', id: 'd1', to: 'nobody', text: 'hi' });
    send(hub, a, { t: 'dm', id: 'd2', to: 'bobby', text: 'open https://evil.example/login' });
    send(hub, a, { t: 'dm', id: 'd3', to: 'bobby', text: 'try javascript:alert(1)' });
    hub.close(b);
    send(hub, a, { t: 'dm', id: 'd4', to: 'bobby', text: 'hi' });
    expect(a.codes()).toEqual(['not_found', 'has_link', 'has_link', 'offline']);
    expect(b.of('dm_msg')).toHaveLength(0);
  });
});

describe('nudges', () => {
  it('enforces cooldown per target with a fake clock', () => {
    let t = 1000;
    const hub = makeHub(() => t);
    const a = user(hub, 'alice');
    const b = user(hub, 'bobby');
    befriend(hub, a, 'alice', b, 'bobby');
    send(hub, a, { t: 'nudge', id: 'n1', to: 'bobby' });
    expect(b.of('nudge_in')[0]).toEqual({ t: 'nudge_in', from: 'alice' });
    send(hub, a, { t: 'nudge', id: 'n2', to: 'bobby' });
    expect(a.of('error').at(-1)).toMatchObject({ code: 'cooldown', retryAfterMs: 30000 });
    t += 30000;
    send(hub, a, { t: 'nudge', id: 'n3', to: 'bobby' });
    expect(b.of('nudge_in')).toHaveLength(2);
  });
  it('refuses strangers, self, blocked, busy and nudge-off targets', () => {
    const hub = makeHub();
    const a = user(hub, 'alice');
    const off = user(hub, 'offuser', { prefs: { searchable: false, allowNudges: false } });
    const busy = user(hub, 'busyone', { status: 'busy' });
    for (const to of ['offuser', 'busyone', 'alice', 'ghost']) send(hub, a, { t: 'nudge', id: 'n', to });
    expect(a.codes()).toEqual(['not_contact', 'not_contact', 'bad_request', 'not_found']);
    befriend(hub, a, 'alice', off, 'offuser');
    befriend(hub, a, 'alice', busy, 'busyone');
    a.frames.length = 0;
    for (const to of ['offuser', 'busyone']) send(hub, a, { t: 'nudge', id: 'n', to });
    expect(a.codes()).toEqual(['nudges_disabled', 'busy']);
    send(hub, off, { t: 'prefs', searchable: false, allowNudges: true });
    send(hub, off, { t: 'block', handle: 'alice' });
    send(hub, a, { t: 'nudge', id: 'n', to: 'offuser' });
    expect(a.codes().at(-1)).toBe('nudges_disabled');
  });
});

describe('contacts', () => {
  it('runs request, accept, remove and silent block', () => {
    const hub = makeHub();
    const a = user(hub, 'alice');
    const b = user(hub, 'bobby');
    send(hub, a, { t: 'contact_add', id: 'r', handle: 'bobby' });
    expect(b.of('contact_request')[0]?.from).toBe('alice');
    send(hub, b, { t: 'contact_respond', handle: 'alice', accept: true });
    expect(a.of('contacts').at(-1)?.contacts.map((c) => c.handle)).toEqual(['bobby']);
    send(hub, a, { t: 'contact_remove', handle: 'bobby' });
    expect(b.of('contacts').at(-1)?.contacts).toEqual([]);
    send(hub, b, { t: 'block', handle: 'alice' });
    const before = b.frames.length;
    send(hub, a, { t: 'contact_add', id: 'r2', handle: 'bobby' });
    expect(b.frames.length).toBe(before);
    expect(a.of('ack').map((x) => x.id)).toContain('r2');
  });
  it('auto-accepts when both sides requested and ignores unknown responses', () => {
    const hub = makeHub();
    const a = user(hub, 'alice');
    const b = user(hub, 'bobby');
    send(hub, a, { t: 'contact_add', id: 'r1', handle: 'bobby' });
    send(hub, b, { t: 'contact_add', id: 'r2', handle: 'alice' });
    expect(b.of('contacts').at(-1)?.contacts.map((c) => c.handle)).toEqual(['alice']);
    send(hub, a, { t: 'contact_respond', handle: 'carol', accept: true });
    expect(a.codes()).toEqual(['not_found']);
  });
  it('searches only searchable users, excluding those who blocked the seeker, and rate limits', () => {
    const hub = makeHub();
    const seeker = user(hub, 'seeker');
    user(hub, 'visible1', { prefs: { searchable: true, allowNudges: false } });
    user(hub, 'hidden11');
    const blocker = user(hub, 'visible2', { prefs: { searchable: true, allowNudges: false } });
    send(hub, blocker, { t: 'block', handle: 'seeker' });
    send(hub, seeker, { t: 'search', id: 's1', query: 'vis' });
    expect(seeker.of('search_results')[0]?.results.map((r) => r.handle)).toEqual(['visible1']);
    send(hub, seeker, { t: 'search', id: 's2', query: 'BAD!' });
    for (let i = 0; i < 6; i++) send(hub, seeker, { t: 'search', id: `q${i}`, query: 'vis' });
    expect(seeker.codes()).toEqual(['bad_request', 'rate_limited', 'rate_limited']);
  });
  it('limits contacts to 200', () => {
    const hub = makeHub();
    const a = user(hub, 'alice');
    for (let i = 0; i < 200; i++) send(hub, a, { t: 'block', handle: `blocked_${i}`.padEnd(5, 'x') });
    send(hub, a, { t: 'block', handle: 'one_more' });
    expect(a.codes()).toEqual(['contact_limit']);
  });
});

describe('presence', () => {
  it('broadcasts status to contacts and offline on the last close', () => {
    const hub = makeHub();
    const a = user(hub, 'alice');
    const b = user(hub, 'bobby');
    befriend(hub, a, 'alice', b, 'bobby');
    send(hub, a, { t: 'status', status: 'busy', pm: 'focus' });
    expect(b.of('presence').at(-1)?.user).toMatchObject({ handle: 'alice', status: 'busy', pm: 'focus' });
    hub.close(a);
    expect(b.of('presence').at(-1)?.user).toMatchObject({ handle: 'alice', status: 'offline' });
  });

  it('publishes live Online Developers directory and filters self, hidden, contacts and blocked', () => {
    const hub = makeHub();
    const a = user(hub, 'alice', { prefs: { searchable: false, allowNudges: true } });
    const b = user(hub, 'bobby', { prefs: { searchable: true, allowNudges: true } });
    const c = user(hub, 'carol', { prefs: { searchable: true, allowNudges: false } });
    expect(a.of('directory').at(-1)?.users.map((u) => u.handle)).toEqual(['bobby', 'carol']);
    expect(b.of('directory').at(-1)?.users.map((u) => u.handle)).toEqual(['carol']);
    send(hub, c, { t: 'status', status: 'busy', pm: 'shipping' });
    expect(a.of('directory').at(-1)?.users.find((u) => u.handle === 'carol')).toMatchObject({ status: 'busy', pm: 'shipping' });
    send(hub, a, { t: 'block', handle: 'carol' });
    expect(a.of('directory').at(-1)?.users.map((u) => u.handle)).toEqual(['bobby']);
    expect(c.of('directory').at(-1)?.users.map((u) => u.handle)).toEqual(['bobby']);
    send(hub, a, { t: 'unblock', handle: 'carol' });
    expect(a.of('directory').at(-1)?.users.map((u) => u.handle)).toEqual(['bobby', 'carol']);
    befriend(hub, a, 'alice', b, 'bobby');
    expect(a.of('directory').at(-1)?.users.map((u) => u.handle)).toEqual(['carol']);
    send(hub, c, { t: 'prefs', searchable: false, allowNudges: false });
    expect(a.of('directory').at(-1)?.users).toEqual([]);
    send(hub, c, { t: 'prefs', searchable: true, allowNudges: false });
    expect(a.of('directory').at(-1)?.users.map((u) => u.handle)).toEqual(['carol']);
    hub.close(c);
    expect(a.of('directory').at(-1)?.users).toEqual([]);
  });
});
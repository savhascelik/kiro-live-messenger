import { CONTACT_REQUEST_RATE, CONTACT_REQUEST_RESEND_MS } from '@kiro-live-messenger/protocol';
import { describe, expect, it } from 'vitest';
import { Hub } from '../src/hub/hub';
import { MemoryStore } from '../src/store/memoryStore';
import { makeHub, send, silent, user } from './hub-helpers';

describe('directory broadcast throttle', () => {
  it('coalesces a burst of status changes into one leading and one trailing broadcast', async () => {
    const hub = new Hub({ store: new MemoryStore(), logger: silent, directoryEveryMs: 50 });
    const viewer = user(hub, 'viewer');
    const flipper = user(hub, 'flipper', { prefs: { searchable: true, allowNudges: false } });
    await new Promise((r) => setTimeout(r, 150));
    const before = viewer.of('directory').length;
    for (let i = 0; i < 20; i++) send(hub, flipper, { t: 'status', status: i % 2 ? 'busy' : 'online', pm: '' });
    expect(viewer.of('directory').length - before).toBe(1);
    await new Promise((r) => setTimeout(r, 80));
    expect(viewer.of('directory').length - before).toBe(2);
    expect(viewer.of('directory').at(-1)?.users[0]).toMatchObject({ handle: 'flipper', status: 'busy' });
    hub.dispose();
  });
});

describe('contact request protection', () => {
  it('never lets a blocked user reach the blocker again, by request, message or nudge', () => {
    const hub = makeHub();
    const a = user(hub, 'alice');
    const b = user(hub, 'bobby');
    send(hub, b, { t: 'block', handle: 'alice' });
    const before = b.frames.length;
    send(hub, a, { t: 'contact_add', id: 'r1', handle: 'bobby' });
    send(hub, a, { t: 'dm', id: 'd1', to: 'bobby', text: 'hi' });
    send(hub, a, { t: 'nudge', id: 'n1', to: 'bobby' });
    expect(b.frames.length).toBe(before);
    expect(a.of('ack').map((x) => x.id)).toEqual(['r1', 'd1']);
  });

  it('notifies the target once per pending request', () => {
    const hub = makeHub();
    const a = user(hub, 'alice');
    const b = user(hub, 'bobby');
    for (let i = 0; i < 3; i++) send(hub, a, { t: 'contact_add', id: `r${i}`, handle: 'bobby' });
    expect(b.of('contact_request')).toHaveLength(1);
  });

  it('keeps a declined sender quiet for 24 hours', () => {
    let t = 0;
    const hub = makeHub(() => t);
    const a = user(hub, 'alice');
    const b = user(hub, 'bobby');
    send(hub, a, { t: 'contact_add', id: 'r1', handle: 'bobby' });
    send(hub, b, { t: 'contact_respond', handle: 'alice', accept: false });
    t += CONTACT_REQUEST_RATE.refillMs;
    send(hub, a, { t: 'contact_add', id: 'r2', handle: 'bobby' });
    expect(b.of('contact_request')).toHaveLength(1);
    t += CONTACT_REQUEST_RESEND_MS;
    send(hub, a, { t: 'contact_add', id: 'r3', handle: 'bobby' });
    expect(b.of('contact_request')).toHaveLength(2);
  });

  it('rate limits requests per sender', () => {
    const hub = makeHub();
    const a = user(hub, 'alice');
    const targets = Array.from({ length: CONTACT_REQUEST_RATE.capacity + 1 }, (_, i) => `target_${i}`);
    for (const h of targets) user(hub, h);
    targets.forEach((h, i) => send(hub, a, { t: 'contact_add', id: `r${i}`, handle: h }));
    expect(a.codes()).toEqual(['rate_limited']);
  });

  it('refuses links in personal messages on the server', () => {
    const hub = makeHub();
    const a = user(hub, 'alice');
    const b = user(hub, 'bobby');
    send(hub, a, { t: 'contact_add', id: 'r', handle: 'bobby' });
    send(hub, b, { t: 'contact_respond', handle: 'alice', accept: true });
    send(hub, a, { t: 'status', status: 'online', pm: 'free tokens at bit.ly/x' });
    expect(b.of('presence').at(-1)?.user).toMatchObject({ handle: 'alice', pm: '' });
  });
});

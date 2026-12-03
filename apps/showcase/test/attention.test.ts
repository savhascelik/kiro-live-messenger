import { describe, expect, it, vi } from 'vitest';
import { createAttention } from '../src/host/attention';
import type { AttentionDeps } from '../src/host/attention';

function setup(permission = 'granted') {
  const shown: { title: string; body: string }[] = [];
  let visibility: () => void = () => undefined;
  let tick: () => void = () => undefined;
  const doc = { hidden: true, title: 'Kiro Live Messenger', addEventListener: (_: string, fn: () => void) => void (visibility = fn) };
  class N {
    static permission = permission;
    static requestPermission = vi.fn(async () => 'granted');
    constructor(title: string, o: { body: string }) {
      shown.push({ title, body: o.body });
    }
  }
  const a = createAttention({
    doc,
    notification: N as unknown as AttentionDeps['notification'],
    setInterval: (fn) => ((tick = fn), 1),
    clearInterval: () => undefined,
    self: () => 'me',
  });
  return { a, doc, shown, N, show: () => ((doc.hidden = false), visibility()), tick: () => tick() };
}

describe('background tab attention', () => {
  it('blinks the title and shows a notification for a message while hidden', () => {
    const s = setup();
    s.a.onFrame({ t: 'dm_msg', msg: { id: 'm', from: 'bob', to: 'me', text: 'hi', at: 1 } });
    expect(s.shown).toEqual([{ title: 'Kiro Live Messenger', body: 'New message from @bob' }]);
    s.tick();
    expect(s.doc.title).toContain('New message from @bob');
    s.show();
    expect(s.doc.title).toBe('Kiro Live Messenger');
  });

  it('covers requests and nudges, ignores own messages and a visible tab', () => {
    const s = setup();
    s.a.onFrame({ t: 'contact_request', from: 'amy' });
    s.a.onFrame({ t: 'nudge_in', from: 'amy' });
    s.a.onFrame({ t: 'dm_msg', msg: { id: 'm', from: 'me', to: 'bob', text: 'hi', at: 1 } });
    expect(s.shown.map((n) => n.body)).toEqual(['@amy wants to add you', '@amy sent you a nudge']);
    s.doc.hidden = false;
    s.a.onFrame({ t: 'nudge_in', from: 'amy' });
    expect(s.shown).toHaveLength(2);
  });

  it('only blinks when notifications are not allowed, and asks once from a gesture', () => {
    const s = setup('default');
    s.a.onFrame({ t: 'nudge_in', from: 'amy' });
    expect(s.shown).toHaveLength(0);
    s.a.requestPermission();
    expect(s.N.requestPermission).toHaveBeenCalledTimes(1);
  });
});

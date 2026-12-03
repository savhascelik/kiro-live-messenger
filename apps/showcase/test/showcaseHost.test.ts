import { describe, expect, it, vi } from 'vitest';
import type { ConnectionState, HostToWebview, ServerFrame } from '@kiro-live-messenger/protocol';
import { SIMULATE_PROMPT_MS, createShowcaseHost } from '../src/host/showcaseHost';
import type { WebRelayClient } from '../src/lobby/relayClient';
import type { WebIdentity } from '../src/lobby/webIdentity';

function setup(stored: string | null = null) {
  let frame: (f: ServerFrame) => void = () => undefined;
  let state: (s: ConnectionState) => void = () => undefined;
  const ok = { ok: true as const, id: 'x1' };
  const client = {
    connect: vi.fn(), close: vi.fn(), setPresence: vi.fn(),
    dm: vi.fn(() => ok), nudge: vi.fn(() => ok), search: vi.fn(() => ok), contactAdd: vi.fn(() => ok), send: vi.fn(() => ok),
    onFrame: (l: (f: ServerFrame) => void) => void (frame = l),
    onState: (l: (s: ConnectionState) => void) => void (state = l),
  } satisfies WebRelayClient;
  let handle = stored;
  const identity: WebIdentity = { handle: () => handle, setHandle: (h) => void (handle = h), sign: vi.fn(), clear: vi.fn() };
  const attention = { onFrame: vi.fn(), requestPermission: vi.fn() };
  const host = createShowcaseHost({ client, identity, attention, openUrl: vi.fn() });
  const got: HostToWebview[] = [];
  host.subscribe((m) => got.push(m));
  const last = <T extends HostToWebview['type']>(t: T) => got.filter((m): m is Extract<HostToWebview, { type: T }> => m.type === t).at(-1);
  return { client, host, got, last, attention, frame: (f: ServerFrame) => frame(f), state: (s: ConnectionState) => state(s) };
}

describe('showcase host', () => {
  it('starts in Demo with the network off and never connects', () => {
    const c = setup('webby');
    c.host.post({ type: 'ready' });
    expect(c.last('init')).toMatchObject({ demoActive: true });
    expect(c.last('status')?.status.network.enabled).toBe(false);
    expect(c.client.connect).not.toHaveBeenCalled();
  });

  it('going live ends the demo, asks for notifications and signs in with net/signIn', () => {
    const c = setup();
    c.host.post({ type: 'settings/setDemo', value: 'off' });
    expect(c.last('settings')).toMatchObject({ demoActive: false });
    expect(c.last('status')?.status.network).toMatchObject({ enabled: true, handle: null });
    expect(c.client.connect).not.toHaveBeenCalled();
    c.host.post({ type: 'net/signIn', handle: '@WebBy', searchable: false, allowNudges: true });
    expect(c.attention.requestPermission).toHaveBeenCalled();
    expect(c.client.connect).toHaveBeenCalledWith('webby', expect.objectContaining({ status: 'online', searchable: false, allowNudges: true }));
    c.frame({ t: 'welcome', handle: 'webby', serverTime: 1, contacts: [], requestsIn: [], blocked: [] });
    c.frame({ t: 'directory', users: [{ handle: 'neo', status: 'online', pm: '', allowNudges: true }] });
    expect(c.last('status')?.status.network.handle).toBe('webby');
    expect(c.last('net/contacts')).toBeTruthy();
    expect(c.last('net/directory')?.users.map((u) => u.handle)).toEqual(['neo']);
  });

  it('auto-connects a returning visitor when switching to Live, and switching back to Demo closes the network', () => {
    const c = setup('webby');
    c.host.post({ type: 'settings/setDemo', value: 'off' });
    expect(c.client.connect).toHaveBeenCalledWith('webby', expect.objectContaining({ searchable: true, allowNudges: true }));
    c.host.post({ type: 'settings/setDemo', value: 'on' });
    expect(c.client.close).toHaveBeenCalled();
    expect(c.last('status')?.status.network.enabled).toBe(false);
    expect(c.last('settings')).toMatchObject({ demoActive: true });
  });

  it('routes contacts, 1:1 messages and nudges to the relay client', () => {
    const c = setup('webby');
    c.host.post({ type: 'net/optIn' });
    c.host.post({ type: 'net/sendDm', to: 'bob', text: 'hi' });
    c.host.post({ type: 'net/nudge', to: 'bob' });
    c.host.post({ type: 'net/search', query: '@Bo' });
    c.host.post({ type: 'net/contactAdd', handle: 'bob' });
    c.host.post({ type: 'net/contactRespond', handle: 'amy', accept: false });
    c.host.post({ type: 'net/block', handle: 'eve' });
    expect(c.client.dm).toHaveBeenCalledWith('bob', 'hi');
    expect(c.client.search).toHaveBeenCalledWith('bo');
    expect(c.client.send).toHaveBeenCalledWith({ t: 'block', handle: 'eve' });
    expect(c.last('net/notice')).toMatchObject({ code: 'delivered' });
    c.frame({ t: 'search_results', id: 'x1', results: [] });
    expect(c.last('net/searchResults')).toMatchObject({ query: 'bo' });
  });

  it('maps incoming frames, alerts the tab and reports failures', () => {
    const c = setup('webby');
    c.host.post({ type: 'net/optIn' });
    const dm: ServerFrame = { t: 'dm_msg', msg: { id: 'm1', from: 'bob', to: 'webby', text: 'yo', at: 1 } };
    c.frame(dm);
    expect(c.attention.onFrame).toHaveBeenCalledWith(dm);
    expect(c.last('net/message')).toMatchObject({ own: false });
    c.client.dm.mockReturnValueOnce({ ok: false, code: 'has_link', retryAfterMs: null } as never);
    c.host.post({ type: 'net/sendDm', to: 'bob', text: 'www.x.com' });
    expect(c.last('net/notice')).toMatchObject({ code: 'has_link' });
    c.state('reconnecting');
    expect(c.last('net/notice')).toMatchObject({ code: 'connection_lost' });
  });

  it('forgets a handle the relay says belongs to someone else', () => {
    const c = setup('webby');
    c.host.post({ type: 'net/optIn' });
    c.frame({ t: 'hello_error', code: 'handle_taken' });
    expect(c.last('status')?.status.network).toMatchObject({ handle: null, lastError: 'handle_taken' });
  });

  it('supports Auto mode and toggles windowRunning & anyRunning for 20s on crew/simulatePrompt', () => {
    vi.useFakeTimers();
    try {
      const c = setup('webby');
      c.host.post({ type: 'settings/setDemo', value: 'off' });
      c.host.post({ type: 'status/setMode', mode: 'auto' });
      expect(c.last('status')?.status).toMatchObject({ mode: 'auto', effective: 'busy', anyRunning: false, windowRunning: false });

      c.host.post({ type: 'crew/simulatePrompt' });
      expect(c.last('status')?.status).toMatchObject({ mode: 'auto', effective: 'online', anyRunning: true, windowRunning: true });
      expect(c.last('crew/snapshot')?.activity).toEqual({ anyRunning: true, windowRunning: true, runningCount: 1 });

      vi.advanceTimersByTime(SIMULATE_PROMPT_MS);
      expect(c.last('status')?.status).toMatchObject({ mode: 'auto', effective: 'busy', anyRunning: false, windowRunning: false });
      expect(c.last('crew/snapshot')?.activity).toEqual({ anyRunning: false, windowRunning: false, runningCount: 0 });
    } finally {
      vi.useRealTimers();
    }
  });
});

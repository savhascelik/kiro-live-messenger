import { describe, expect, it, vi } from 'vitest';
import type { EffectiveStatus, HostToWebview, ServerFrame } from '@kiro-live-messenger/protocol';
import type { RelayClientEvent } from '@kiro-live-messenger/net-client';
import { readSettings, SETTING } from '../src/config';
import { NetService } from '../src/net/netService';
import type { RelayClientLike } from '../src/net/netService';
import { memento, silentLog } from './helpers';

function fakeClient() {
  let listener: (e: RelayClientEvent) => void = () => undefined;
  const c = {
    connect: vi.fn(async () => undefined), disconnect: vi.fn(), setStatus: vi.fn(), setPrefs: vi.fn(),
    joinLobby: vi.fn(), leaveLobby: vi.fn(), sayLobby: vi.fn(() => true), sendDm: vi.fn(() => true),
    nudge: vi.fn(() => true), search: vi.fn(() => true), addContact: vi.fn(() => true),
    respondContact: vi.fn(() => true), removeContact: vi.fn(), block: vi.fn(), unblock: vi.fn(),
    searchQuery: vi.fn(() => 'ne'), on: vi.fn((l: (e: RelayClientEvent) => void) => { listener = l; return () => undefined; }),
  };
  return { c: c as unknown as RelayClientLike, raw: c, emit: (e: RelayClientEvent) => listener(e) };
}

function make(opts: { enabled?: boolean; effective?: EffectiveStatus; handle?: string | null; consent?: boolean; visible?: boolean } = {}) {
  const values: Record<string, unknown> = { [SETTING.networkEnabled]: opts.enabled ?? false };
  let effective: EffectiveStatus = opts.effective ?? 'online';
  const fake = fakeClient();
  const createClient = vi.fn(() => fake.c);
  const posts: HostToWebview[] = [];
  const onUnread = vi.fn();
  const enableNetwork = vi.fn(async () => void (values[SETTING.networkEnabled] = true));
  const showModal = vi.fn(async (_m: string, _d: string, button: string) => (opts.consent === false ? undefined : button));
  const clear = vi.fn(async () => undefined);
  const svc = new NetService({
    version: '1.0.0', settings: () => readSettings((k) => values[k]), effective: () => effective,
    identityStore: {
      load: async () => (opts.handle === undefined ? null : { publicKey: 'k'.repeat(43), privateKeyPkcs8: 'x', handle: opts.handle }),
      save: async () => undefined, clear,
    },
    createClient, post: (m) => void posts.push(m), memento: memento(),
    consent: { serverUrl: () => 'wss://livemessenger.flownie.com/ws', showModal }, enableNetwork,
    writePrefs: async () => undefined, confirmReset: async () => true, viewVisible: () => opts.visible ?? false,
    onUnread, onState: () => undefined, log: silentLog,
  });
  return { svc, fake, createClient, posts, values, setEffective: (e: EffectiveStatus) => void (effective = e), onUnread, enableNetwork, showModal, clear };
}

const noticeCodes = (posts: HostToWebview[]) => posts.flatMap((m) => (m.type === 'net/notice' ? [m.code] : []));

describe('NetService gating', () => {
  it('never constructs a client while the network is disabled', async () => {
    const { svc, createClient } = make({ enabled: false, handle: 'neo' });
    await svc.init();
    svc.evaluate();
    await svc.claimHandle('neo');
    expect(createClient).not.toHaveBeenCalled();
    expect(svc.networkState()).toMatchObject({ enabled: false, connection: 'disabled' });
  });

  it('does not connect without a handle, and a claim while disabled reports network_disabled', async () => {
    const m = make({ enabled: true });
    await m.svc.init();
    expect(m.createClient).not.toHaveBeenCalled();
    m.values[SETTING.networkEnabled] = false;
    await m.svc.claimHandle('neo');
    await m.svc.claimHandle('x');
    expect(noticeCodes(m.posts)).toEqual(['network_disabled', 'invalid_handle']);
  });

  it('connects when enabled with a handle and joins the lounge when online', async () => {
    const m = make({ enabled: true, handle: 'neo' });
    await m.svc.init();
    expect(m.createClient).toHaveBeenCalledTimes(1);
    expect(m.fake.raw.connect).toHaveBeenCalledWith({
      handle: 'neo', status: 'online', pm: '', prefs: { searchable: false, allowNudges: false },
    });
    expect(m.fake.raw.joinLobby).toHaveBeenCalled();
  });

  it('disconnects in offline mode and reconnects afterwards', async () => {
    const m = make({ enabled: true, handle: 'neo' });
    await m.svc.init();
    m.setEffective('offline');
    m.svc.evaluate();
    expect(m.fake.raw.disconnect).toHaveBeenCalled();
    m.setEffective('online');
    m.svc.evaluate();
    expect(m.createClient).toHaveBeenCalledTimes(2);
  });

  it('sets busy and leaves the lounge when the effective status becomes busy', async () => {
    const m = make({ enabled: true, handle: 'neo' });
    await m.svc.init();
    m.setEffective('busy');
    m.svc.evaluate();
    expect(m.fake.raw.setStatus).toHaveBeenCalledWith('busy', '');
    expect(m.fake.raw.leaveLobby).toHaveBeenCalled();
    expect(m.createClient).toHaveBeenCalledTimes(1);
    m.setEffective('online');
    m.svc.evaluate();
    expect(m.fake.raw.setStatus).toHaveBeenLastCalledWith('online', '');
    expect(m.fake.raw.joinLobby).toHaveBeenCalledTimes(2);
  });

  it('claims a handle, connects, and clears it after a fatal hello error', async () => {
    const m = make({ enabled: true });
    await m.svc.init();
    await m.svc.claimHandle('@Neo');
    expect(m.fake.raw.connect).toHaveBeenCalledWith(expect.objectContaining({ handle: 'neo' }));
    m.fake.emit({ type: 'state', state: 'error', handle: null, lastError: 'handle_taken' });
    expect(noticeCodes(m.posts)).toEqual(['handle_taken']);
    expect(m.fake.raw.disconnect).toHaveBeenCalled();
    expect(m.svc.networkState()).toMatchObject({ handle: null, connection: 'error' });
  });
});

describe('NetService events and actions', () => {
  it('maps frames to the webview and counts unread while hidden', async () => {
    const m = make({ enabled: true, handle: 'neo' });
    await m.svc.init();
    m.fake.emit({ type: 'state', state: 'connected', handle: 'neo', lastError: null });
    const dm: ServerFrame = { t: 'dm_msg', msg: { id: 'a', from: 'trin', to: 'neo', text: 'hi', at: 1 } };
    m.fake.emit({ type: 'frame', frame: dm });
    m.fake.emit({ type: 'frame', frame: { t: 'nudge_in', from: 'trin', via: 'contact' } });
    m.fake.emit({ type: 'frame', frame: { t: 'dm_msg', msg: { id: 'b', from: 'neo', to: 'trin', text: 'yo', at: 2 } } });
    expect(m.posts.map((p) => p.type)).toEqual(['net/message', 'net/nudge', 'net/message']);
    expect(m.onUnread).toHaveBeenLastCalledWith(2);
    m.svc.onViewVisible();
    expect(m.onUnread).toHaveBeenLastCalledWith(0);
  });

  it('does not count unread while the view is visible', async () => {
    const m = make({ enabled: true, handle: 'neo', visible: true });
    await m.svc.init();
    m.fake.emit({ type: 'frame', frame: { t: 'nudge_in', from: 'trin', via: 'lobby' } });
    expect(m.onUnread).not.toHaveBeenCalled();
  });

  it('delegates actions to the client and reports when there is none', async () => {
    const m = make({ enabled: true, handle: 'neo' });
    await m.svc.init();
    m.svc.sayLobby('hi');
    m.svc.nudge('trin');
    m.svc.block('trin');
    expect(m.fake.raw.sayLobby).toHaveBeenCalledWith('hi');
    expect(m.fake.raw.nudge).toHaveBeenCalledWith('trin');
    expect(m.fake.raw.block).toHaveBeenCalledWith('trin');
    const off = make({ enabled: false });
    off.svc.sayLobby('hi');
    expect(noticeCodes(off.posts)).toEqual(['network_disabled']);
  });

  it('enables the network only when the user accepts the modal consent', async () => {
    const yes = make({ consent: true });
    await yes.svc.optIn();
    expect(yes.showModal.mock.calls[0]?.[1]).toContain('wss://livemessenger.flownie.com/ws');
    expect(yes.showModal.mock.calls[0]?.[1]).toContain('never leave this machine');
    expect(yes.enableNetwork).toHaveBeenCalled();
    const no = make({ consent: false });
    await no.svc.optIn();
    expect(no.enableNetwork).not.toHaveBeenCalled();
    expect(noticeCodes(no.posts)).toEqual(['consent_declined']);
  });

  it('sanitizes the personal message and rejects code-like text', async () => {
    const m = make({ enabled: true, handle: 'neo' });
    await m.svc.init();
    m.svc.setPersonalMessage('  coding   hard  ');
    expect(m.fake.raw.setStatus).toHaveBeenCalledWith('online', 'coding hard');
    expect(m.svc.networkState().personalMessage).toBe('coding hard');
    m.svc.setPersonalMessage('import x from "y"');
    expect(noticeCodes(m.posts)).toEqual(['looks_like_code']);
  });

  it('reset identity disconnects and clears the stored identity', async () => {
    const m = make({ enabled: true, handle: 'neo' });
    await m.svc.init();
    await m.svc.resetIdentity();
    expect(m.fake.raw.disconnect).toHaveBeenCalled();
    expect(m.clear).toHaveBeenCalled();
    expect(m.svc.networkState().handle).toBeNull();
  });
});
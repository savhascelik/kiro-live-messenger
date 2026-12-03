import { describe, expect, it, vi } from 'vitest';
import type { EffectiveStatus, HostToWebview, ServerFrame } from '@kiro-live-messenger/protocol';
import type { RelayClientEvent } from '@kiro-live-messenger/net-client';
import { readSettings, SETTING } from '../src/config';
import { NetService } from '../src/net/netService';
import type { RelayClientLike } from '../src/net/netService';
import { silentLog } from './helpers';

function fakeClient() {
  let listener: (e: RelayClientEvent) => void = () => undefined;
  const c = {
    connect: vi.fn(async () => undefined), disconnect: vi.fn(), setStatus: vi.fn(), setPrefs: vi.fn(),
    sendDm: vi.fn(() => true),
    nudge: vi.fn(() => true), search: vi.fn(() => true), addContact: vi.fn(() => true),
    respondContact: vi.fn(() => true), removeContact: vi.fn(), block: vi.fn(), unblock: vi.fn(),
    searchQuery: vi.fn(() => 'ne'), on: vi.fn((l: (e: RelayClientEvent) => void) => { listener = l; return () => undefined; }),
  };
  return { c: c as unknown as RelayClientLike, raw: c, emit: (e: RelayClientEvent) => listener(e) };
}

function make(opts: { enabled?: boolean; effective?: EffectiveStatus; handle?: string | null; consent?: boolean; visible?: boolean } = {}) {
  const values: Record<string, unknown> = { [SETTING.networkEnabled]: opts.enabled ?? false };
  let effective: EffectiveStatus = opts.effective ?? 'online';
  let storedHandle: string | null | undefined = opts.handle;
  const fake = fakeClient();
  const createClient = vi.fn(() => fake.c);
  const posts: HostToWebview[] = [];
  const onUnread = vi.fn();
  const onState = vi.fn();
  const enableNetwork = vi.fn(async () => void (values[SETTING.networkEnabled] = true));
  const writePrefs = vi.fn(async (searchable: boolean, allowNudges: boolean) => {
    values[SETTING.searchable] = searchable;
    values[SETTING.allowNudges] = allowNudges;
  });
  const writePersonalMessage = vi.fn(async (text: string) => void (values[SETTING.personalMessage] = text));
  const showModal = vi.fn(async (_m: string, _d: string, button: string) => (opts.consent === false ? undefined : button));
  const clear = vi.fn(async () => { storedHandle = undefined; });
  const svc = new NetService({
    version: '1.0.0', settings: () => readSettings((k) => values[k]), effective: () => effective,
    identityStore: {
      load: async () => (storedHandle === undefined ? null : { publicKey: 'k'.repeat(43), privateKeyPkcs8: 'x', handle: storedHandle }),
      save: async () => undefined, clear,
    },
    createClient, post: (m) => void posts.push(m),
    consent: { serverUrl: () => 'wss://livemessenger.flownie.com/ws', showModal }, enableNetwork,
    writePrefs, writePersonalMessage, confirmReset: async () => true, viewVisible: () => opts.visible ?? false,
    onUnread, onState, log: silentLog,
  });
  return {
    svc, fake, createClient, posts, values,
    setEffective: (e: EffectiveStatus) => void (effective = e),
    setStoredHandle: (h: string | null | undefined) => void (storedHandle = h),
    onUnread, onState, enableNetwork, writePrefs, writePersonalMessage, showModal, clear,
  };
}

const noticeCodes = (posts: HostToWebview[]) => posts.flatMap((m) => (m.type === 'net/notice' ? [m.code] : []));

describe('NetService gating & single-step signIn', () => {
  it('never constructs a client while the network is disabled', async () => {
    const { svc, createClient } = make({ enabled: false, handle: 'neo' });
    await svc.init();
    svc.evaluate();
    await svc.claimHandle('neo');
    expect(createClient).not.toHaveBeenCalled();
    expect(svc.networkState()).toMatchObject({ enabled: false, connection: 'disabled' });
  });

  it('signs in with one step via signIn() without popping the modal consent', async () => {
    const m = make({ enabled: false });
    await m.svc.init();
    await m.svc.signIn('@Neo_One', true, true);
    expect(m.showModal).not.toHaveBeenCalled();
    expect(m.enableNetwork).toHaveBeenCalledTimes(1);
    expect(m.writePrefs).toHaveBeenCalledWith(true, true);
    expect(m.fake.raw.connect).toHaveBeenCalledWith({
      handle: 'neo_one', status: 'online', pm: '', prefs: { searchable: true, allowNudges: true },
    });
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

  it('connects when enabled with a handle', async () => {
    const m = make({ enabled: true, handle: 'neo' });
    await m.svc.init();
    expect(m.createClient).toHaveBeenCalledTimes(1);
    expect(m.fake.raw.connect).toHaveBeenCalledWith({
      handle: 'neo', status: 'online', pm: '', prefs: { searchable: false, allowNudges: false },
    });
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

  it('sets busy on the same connection when the effective status becomes busy', async () => {
    const m = make({ enabled: true, handle: 'neo' });
    await m.svc.init();
    m.setEffective('busy');
    m.svc.evaluate();
    expect(m.fake.raw.setStatus).toHaveBeenCalledWith('busy', '');
    expect(m.createClient).toHaveBeenCalledTimes(1);
    m.setEffective('online');
    m.svc.evaluate();
    expect(m.fake.raw.setStatus).toHaveBeenLastCalledWith('online', '');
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

  it('syncs identity claim and reset across windows via reloadIdentity() without Reload Window', async () => {
    const winB = make({ enabled: true, handle: null });
    await winB.svc.init();
    expect(winB.createClient).not.toHaveBeenCalled();

    winB.setStoredHandle('trin');
    await winB.svc.reloadIdentity();
    expect(winB.svc.networkState().handle).toBe('trin');
    expect(winB.fake.raw.connect).toHaveBeenCalledWith(expect.objectContaining({ handle: 'trin' }));

    winB.setStoredHandle(undefined);
    await winB.svc.reloadIdentity();
    expect(winB.svc.networkState().handle).toBeNull();
    expect(winB.fake.raw.disconnect).toHaveBeenCalled();
  });
});

describe('NetService events and actions', () => {
  it('maps frames (including directory) to the webview and counts unread while hidden', async () => {
    const m = make({ enabled: true, handle: 'neo' });
    await m.svc.init();
    m.fake.emit({ type: 'state', state: 'connected', handle: 'neo', lastError: null });
    const dm: ServerFrame = { t: 'dm_msg', msg: { id: 'a', from: 'trin', to: 'neo', text: 'hi', at: 1 } };
    m.fake.emit({ type: 'frame', frame: dm });
    m.fake.emit({ type: 'frame', frame: { t: 'directory', users: [{ handle: 'trin', status: 'online', pm: '', allowNudges: true }] } });
    m.fake.emit({ type: 'frame', frame: { t: 'nudge_in', from: 'trin' } });
    m.fake.emit({ type: 'frame', frame: { t: 'dm_msg', msg: { id: 'b', from: 'neo', to: 'trin', text: 'yo', at: 2 } } });
    expect(m.posts.map((p) => p.type)).toEqual(['net/message', 'net/directory', 'net/nudge', 'net/message']);
    expect(m.onUnread).toHaveBeenLastCalledWith(2);
    m.svc.onViewVisible();
    expect(m.onUnread).toHaveBeenLastCalledWith(0);
  });

  it('does not count unread while the view is visible', async () => {
    const m = make({ enabled: true, handle: 'neo', visible: true });
    await m.svc.init();
    m.fake.emit({ type: 'frame', frame: { t: 'nudge_in', from: 'trin' } });
    expect(m.onUnread).not.toHaveBeenCalled();
  });

  it('delegates actions to the client and reports when there is none', async () => {
    const m = make({ enabled: true, handle: 'neo' });
    await m.svc.init();
    m.svc.sendDm('trin', 'hi');
    m.svc.nudge('trin');
    m.svc.block('trin');
    expect(m.fake.raw.sendDm).toHaveBeenCalledWith('trin', 'hi');
    expect(m.fake.raw.nudge).toHaveBeenCalledWith('trin');
    expect(m.fake.raw.block).toHaveBeenCalledWith('trin');
    const off = make({ enabled: false });
    off.svc.sendDm('trin', 'hi');
    expect(noticeCodes(off.posts)).toEqual(['network_disabled']);
  });

  it('enables the network via optIn command only when the user accepts the modal consent', async () => {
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

  it('stores personalMessage in global configuration and syncs across windows via evaluate()', async () => {
    const m = make({ enabled: true, handle: 'neo' });
    await m.svc.init();
    m.svc.setPersonalMessage('  coding   hard  ');
    expect(m.fake.raw.setStatus).toHaveBeenCalledWith('online', 'coding hard');
    expect(m.svc.networkState().personalMessage).toBe('coding hard');
    expect(m.writePersonalMessage).toHaveBeenCalledWith('coding hard');
    m.values[SETTING.personalMessage] = 'synced from other window';
    m.svc.evaluate();
    expect(m.fake.raw.setStatus).toHaveBeenLastCalledWith('online', 'synced from other window');
    expect(m.svc.networkState().personalMessage).toBe('synced from other window');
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

import { describe, expect, it, vi } from 'vitest';
import type { ConnectionState, HostToWebview, ServerFrame } from '@kiro-live-messenger/protocol';
import { createShowcaseHost } from '../src/host/showcaseHost';
import type { LobbyClient } from '../src/lobby/lobbyClient';

function fakeLobby() {
  const frameL: ((f: ServerFrame) => void)[] = [];
  const stateL: ((s: ConnectionState) => void)[] = [];
  const lobby: LobbyClient = {
    connect: vi.fn(),
    close: vi.fn(),
    say: vi.fn(() => ({ ok: true as const })),
    nudge: vi.fn(() => ({ ok: true as const })),
    join: vi.fn(),
    leave: vi.fn(),
    setStatus: vi.fn(),
    setAllowNudges: vi.fn(),
    block: vi.fn(),
    unblock: vi.fn(),
    onFrame: (l) => void frameL.push(l),
    onState: (l) => void stateL.push(l),
  };
  return { lobby, frame: (f: ServerFrame) => frameL.forEach((l) => l(f)), state: (s: ConnectionState) => stateL.forEach((l) => l(s)) };
}

function setup() {
  const f = fakeLobby();
  const openUrl = vi.fn();
  const host = createShowcaseHost({ lobby: f.lobby, openUrl });
  const got: HostToWebview[] = [];
  host.subscribe((m) => got.push(m));
  const lastStatus = () => got.filter((m) => m.type === 'status').pop();
  return { ...f, host, got, openUrl, lastStatus };
}

const welcome: ServerFrame = { t: 'welcome', handle: 'guest_ab12', guest: true, serverTime: 1, contacts: [], requestsIn: [], blocked: [] };

describe('showcase host', () => {
  it('answers ready with init and an offline-network status', () => {
    const { host, got, lastStatus } = setup();
    host.post({ type: 'ready' });
    expect(got[0]).toMatchObject({ type: 'init', selfName: 'my-app', demoActive: true });
    const s = lastStatus();
    expect(s?.type === 'status' && s.status.network).toMatchObject({ enabled: false, connection: 'disabled', guest: true });
  });

  it('connects as a guest on opt-in and joins the lounge after the welcome', () => {
    const { host, lobby, frame, state, lastStatus } = setup();
    host.post({ type: 'net/optIn' });
    expect(lobby.connect).toHaveBeenCalledTimes(1);
    state('connected');
    frame(welcome);
    const s = lastStatus();
    expect(s?.type === 'status' && s.status.network).toMatchObject({ enabled: true, handle: 'guest_ab12', guest: true, connection: 'connected' });
    expect(lobby.setStatus).toHaveBeenCalledWith('online');
    expect(lobby.join).toHaveBeenCalled();
  });

  it('reports DMs, search, contacts and handle claims as not available for guests', () => {
    const { host, got, lobby } = setup();
    host.post({ type: 'net/sendDm', to: 'bob', text: 'hi' });
    host.post({ type: 'net/search', query: 'bo' });
    host.post({ type: 'net/contactAdd', handle: 'bob' });
    host.post({ type: 'net/claimHandle', handle: 'bob' });
    const notices = got.filter((m) => m.type === 'net/notice');
    expect(notices).toHaveLength(4);
    expect(notices.every((m) => m.type === 'net/notice' && m.code === 'guest_forbidden')).toBe(true);
    expect(lobby.say).not.toHaveBeenCalled();
  });

  it('sends lounge chat and nudges, and surfaces refusals as notices', () => {
    const { host, got, lobby } = setup();
    host.post({ type: 'net/sendLobby', text: 'hello' });
    expect(lobby.say).toHaveBeenCalledWith('hello');
    host.post({ type: 'net/nudge', to: 'bob' });
    expect(got.at(-1)).toMatchObject({ type: 'net/notice', code: 'delivered', level: 'info' });
    vi.mocked(lobby.nudge).mockReturnValueOnce({ ok: false, code: 'cooldown', retryAfterMs: 20000 });
    host.post({ type: 'net/nudge', to: 'bob' });
    expect(got.at(-1)).toMatchObject({ type: 'net/notice', code: 'cooldown', retryAfterMs: 20000, level: 'error' });
  });

  it('handles status modes, prefs, block and links', () => {
    const { host, lobby, lastStatus, openUrl, frame } = setup();
    host.post({ type: 'net/optIn' });
    frame(welcome);
    host.post({ type: 'status/setMode', mode: 'busy' });
    expect(lobby.leave).toHaveBeenCalled();
    expect(lastStatus()?.type === 'status' && lastStatus()).toMatchObject({ status: { mode: 'busy', effective: 'busy' } });
    host.post({ type: 'status/setMode', mode: 'offline' });
    expect(lobby.close).toHaveBeenCalled();
    host.post({ type: 'status/setMode', mode: 'auto' });
    expect(lobby.join).toHaveBeenCalled();
    host.post({ type: 'net/setPrefs', searchable: true, allowNudges: true });
    expect(lobby.setAllowNudges).toHaveBeenCalledWith(true);
    host.post({ type: 'net/block', handle: 'bob' });
    expect(lobby.block).toHaveBeenCalledWith('bob');
    host.post({ type: 'openExternal', target: 'repository' });
    expect(openUrl).toHaveBeenCalledWith('repository');
  });

  it('maps relay frames to webview messages and announces lost connections', () => {
    const { host, got, frame, state } = setup();
    host.post({ type: 'net/optIn' });
    frame(welcome);
    frame({ t: 'dm_msg', msg: { id: 'a', from: 'bob', to: 'guest_ab12', text: 'yo', at: 1 } });
    frame({ t: 'lobby_msg', msg: { id: 'b', from: 'guest_ab12', to: null, text: 'mine', at: 2 } });
    frame({ t: 'nudge_in', from: 'bob', via: 'lobby' });
    expect(got).toContainEqual({ type: 'net/nudge', from: 'bob' });
    expect(got.find((m) => m.type === 'net/message' && m.channel === 'lobby')).toMatchObject({ own: true });
    state('reconnecting');
    expect(got.some((m) => m.type === 'net/notice' && m.code === 'connection_lost')).toBe(true);
    frame({ t: 'hello_error', code: 'too_many_connections' });
    expect(got.at(-1)).toMatchObject({ type: 'status' });
  });
});

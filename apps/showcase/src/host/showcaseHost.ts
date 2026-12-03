import { serverFrameToWebview } from '@kiro-live-messenger/protocol';
import type {
  EffectiveStatus,
  HostToWebview,
  NetworkState,
  NoticeCode,
  StatusMode,
  StatusState,
  UiSettings,
  WebviewToHost,
} from '@kiro-live-messenger/protocol';
import type { HostPort } from '@kiro-live-messenger/ui';
import type { LobbyClient, SendResult } from '../lobby/lobbyClient';

export interface ShowcaseHostDeps {
  lobby: LobbyClient;
  openUrl(target: 'homepage' | 'repository'): void;
}

const GUEST_ONLY: WebviewToHost['type'][] = [
  'net/sendDm',
  'net/search',
  'net/contactAdd',
  'net/contactRespond',
  'net/contactRemove',
  'net/claimHandle',
  'net/setPersonalMessage',
];

/** A HostPort that plays the extension host for the web showcase. Visitors are guests. */
export function createShowcaseHost(deps: ShowcaseHostDeps): HostPort {
  const { lobby } = deps;
  const listeners = new Set<(msg: HostToWebview) => void>();
  let mode: StatusMode = 'online';
  let settings: UiSettings = { sound: true, notifyKiroFinished: false, demoMode: 'on' };
  let network: NetworkState = {
    enabled: false,
    connection: 'disabled',
    handle: null,
    guest: true,
    searchable: false,
    allowNudges: false,
    personalMessage: '',
    lastError: null,
  };

  const emit = (msg: HostToWebview): void => listeners.forEach((l) => l(msg));
  const effective = (): EffectiveStatus => (mode === 'offline' ? 'offline' : mode === 'busy' ? 'busy' : 'online');
  const state = (): StatusState => ({ mode, effective: effective(), anyRunning: false, network });
  const emitStatus = (): void => emit({ type: 'status', status: state() });
  const notice = (code: NoticeCode, level: 'info' | 'error', retryAfterMs: number | null = null): void =>
    emit({ type: 'net/notice', level, code, retryAfterMs });
  const report = (result: SendResult): void => {
    if (!result.ok) notice(result.code, 'error', result.retryAfterMs);
  };
  const applyPresence = (): void => {
    if (effective() === 'offline') return;
    lobby.setStatus(effective() === 'busy' ? 'busy' : 'online');
    if (effective() === 'busy') lobby.leave();
    else lobby.join();
  };

  lobby.onState((connection) => {
    network = { ...network, connection };
    if (connection === 'reconnecting') notice('connection_lost', 'error');
    emitStatus();
  });
  lobby.onFrame((frame) => {
    if (frame.t === 'welcome') {
      network = { ...network, handle: frame.handle, guest: frame.guest, lastError: null };
      emitStatus();
      applyPresence();
    } else if (frame.t === 'hello_error') {
      network = { ...network, lastError: frame.code };
      notice(frame.code, 'error');
      emitStatus();
    }
    for (const out of serverFrameToWebview(frame, { selfHandle: network.handle, searchQuery: () => '' })) emit(out);
  });

  const setMode = (next: StatusMode): void => {
    mode = next;
    if (network.enabled) {
      if (effective() === 'offline') lobby.close();
      else {
        lobby.connect();
        applyPresence();
      }
    }
    emitStatus();
  };

  const handle = (msg: WebviewToHost): void => {
    if (GUEST_ONLY.includes(msg.type)) return notice('guest_forbidden', 'error');
    switch (msg.type) {
      case 'ready':
        emit({ type: 'init', version: '1.0.0', selfName: 'my-app', settings, demoActive: true });
        return emitStatus();
      case 'net/optIn':
        network = { ...network, enabled: true, connection: 'connecting' };
        emitStatus();
        if (effective() !== 'offline') lobby.connect();
        return;
      case 'status/setMode':
        return setMode(msg.mode);
      case 'net/lobbyJoin':
        return lobby.join();
      case 'net/lobbyLeave':
        return lobby.leave();
      case 'net/sendLobby':
        return report(lobby.say(msg.text));
      case 'net/nudge': {
        const result = lobby.nudge(msg.to);
        return result.ok ? notice('delivered', 'info') : report(result);
      }
      case 'net/setPrefs':
        lobby.setAllowNudges(msg.allowNudges);
        network = { ...network, allowNudges: msg.allowNudges };
        return emitStatus();
      case 'net/block':
        return lobby.block(msg.handle);
      case 'net/unblock':
        return lobby.unblock(msg.handle);
      case 'settings/set':
        settings = { ...settings, [msg.key]: msg.value };
        return emit({ type: 'settings', settings, demoActive: true });
      case 'openExternal':
        return deps.openUrl(msg.target);
      default:
        return;
    }
  };

  return {
    post: handle,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

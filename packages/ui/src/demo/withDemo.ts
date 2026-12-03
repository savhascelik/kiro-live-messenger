import type { HostToWebview, NetworkState, StatusMode, StatusState } from '@kiro-live-messenger/protocol';
import type { HostPort } from '../port';
import type { DemoEngine } from './engine';
import { CAST, DEMO_SELF, chat } from './lounge';

type Listener = (msg: HostToWebview) => void;

function demoStatus(mode: StatusMode, anyRunning: boolean): StatusState {
  const effective = mode === 'offline' ? 'offline' : mode === 'busy' ? 'busy' : mode === 'auto' && !anyRunning ? 'busy' : 'online';
  const network: NetworkState = {
    enabled: true,
    connection: effective === 'offline' ? 'disabled' : 'connected',
    handle: DEMO_SELF,
    guest: false,
    searchable: false,
    allowNudges: true,
    personalMessage: '',
    lastError: null,
  };
  return { mode, effective, anyRunning, network };
}

/**
 * Wraps a real port with the scripted demo. While demo is active the host's crew data is
 * replaced; while the network is also disabled the lounge is simulated locally.
 */
export function withDemo(port: HostPort, engine: DemoEngine): HostPort {
  const listeners = new Set<Listener>();
  let unsubscribe: (() => void) | null = null;
  let demoActive = false;
  let netEnabled = false;
  let mode: StatusMode = 'auto';
  let anyRunning = false;
  let realStatus: StatusState | null = null;
  let modeSeen = false;
  let counter = 0;

  const emit: Listener = (msg) => listeners.forEach((l) => l(msg));
  const fakeNet = (): boolean => demoActive && !netEnabled;
  const refreshStatus = (): void => {
    if (fakeNet()) emit({ type: 'status', status: demoStatus(mode, anyRunning) });
    else if (realStatus) emit({ type: 'status', status: realStatus });
  };

  const sink: Listener = (msg) => {
    if (msg.type === 'crew/snapshot') {
      anyRunning = msg.activity.anyRunning;
      emit(msg);
      refreshStatus();
    } else if (msg.type.startsWith('net/')) {
      if (fakeNet() && mode !== 'offline') emit(msg);
    } else emit(msg);
  };

  const setDemo = (active: boolean): void => {
    if (active === demoActive) return;
    demoActive = active;
    if (active) engine.start(sink);
    else engine.stop();
    refreshStatus();
  };

  const fromHost: Listener = (msg) => {
    switch (msg.type) {
      case 'init':
      case 'settings':
        emit(msg);
        setDemo(msg.demoActive);
        return;
      case 'status':
        realStatus = msg.status;
        netEnabled = msg.status.network.enabled;
        if (!modeSeen) {
          modeSeen = true;
          mode = msg.status.mode;
        }
        if (fakeNet()) refreshStatus();
        else emit(msg);
        return;
      case 'crew/snapshot':
      case 'crew/event':
        if (!demoActive) emit(msg);
        return;
      default:
        emit(msg);
    }
  };

  const postFake = (msg: Parameters<HostPort['post']>[0]): boolean => {
    if (!fakeNet()) return false;
    switch (msg.type) {
      case 'status/setMode':
        mode = msg.mode;
        refreshStatus();
        return true;
      case 'net/sendLobby': {
        const id = `d-own${counter++}`;
        emit({ type: 'net/message', channel: 'lobby', own: true, msg: chat(id, DEMO_SELF, msg.text, engine.now()) });
        const reply = CAST[counter % CAST.length]?.handle ?? 'pixel_pam';
        engine.later(() => emit({ type: 'net/message', channel: 'lobby', own: false, msg: chat(`d-re${counter++}`, reply, 'ha, same here', engine.now()) }), 1500);
        return true;
      }
      case 'net/nudge':
        emit({ type: 'net/notice', level: 'info', code: 'delivered', retryAfterMs: null });
        engine.later(() => emit({ type: 'net/nudge', from: msg.to }), 2000);
        return true;
      case 'net/lobbyJoin':
      case 'net/lobbyLeave':
        return true;
      default:
        return false;
    }
  };

  return {
    post(msg) {
      if (!postFake(msg)) port.post(msg);
    },
    subscribe(listener) {
      listeners.add(listener);
      if (listeners.size === 1) unsubscribe = port.subscribe(fromHost);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) {
          unsubscribe?.();
          unsubscribe = null;
          engine.stop();
          demoActive = false;
        }
      };
    },
  };
}

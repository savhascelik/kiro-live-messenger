import type { CrewActivity, CrewBuddyView, HostToWebview } from '@kiro-live-messenger/protocol';
import type { HostPort } from '../port';
import type { DemoEngine } from './engine';

type Listener = (msg: HostToWebview) => void;
type Snapshot = { type: 'crew/snapshot'; buddies: CrewBuddyView[]; activity: CrewActivity };
const EMPTY: Snapshot = { type: 'crew/snapshot', buddies: [], activity: { anyRunning: false, windowRunning: false, runningCount: 0 } };

/**
 * Wraps a real port with the scripted Kiro Crew demo. Demo and live are mutually exclusive:
 * while the host says demo is active, the host's crew data is held back and the script plays;
 * the moment it says otherwise the script and all its timers stop, and the latest real crew
 * snapshot (or an empty list) replaces the demo buddies. The demo never touches the network:
 * status, contacts, messages and nudges always come from the real host.
 */
export function withDemo(port: HostPort, engine: DemoEngine): HostPort {
  const listeners = new Set<Listener>();
  let unsubscribe: (() => void) | null = null;
  let demoActive = false;
  let lastReal: Snapshot = EMPTY;

  const emit: Listener = (msg) => listeners.forEach((l) => l(msg));
  /** Drops anything the script emits after it was told to stop. */
  const sink: Listener = (msg) => {
    if (demoActive && msg.type.startsWith('crew/')) emit(msg);
  };

  const setDemo = (active: boolean): void => {
    if (active === demoActive) return;
    demoActive = active;
    if (active) return engine.start(sink);
    engine.stop();
    emit(lastReal);
  };

  const fromHost: Listener = (msg) => {
    switch (msg.type) {
      case 'init':
      case 'settings':
        emit(msg);
        return setDemo(msg.demoActive);
      case 'crew/snapshot':
        lastReal = msg;
        if (!demoActive) emit(msg);
        return;
      case 'crew/event':
        if (!demoActive) emit(msg);
        return;
      default:
        emit(msg);
    }
  };

  return {
    post: (msg) => port.post(msg),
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

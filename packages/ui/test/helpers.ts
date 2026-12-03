import type { ChatMsg, CrewBuddyView, StatusState, UserPresence } from '@kiro-live-messenger/protocol';
import type { HostPort } from '../src/port';
import type { HostToWebview, WebviewToHost } from '@kiro-live-messenger/protocol';

export function buddy(over: Partial<CrewBuddyView> = {}): CrewBuddyView {
  return {
    id: 'window:c:/a',
    kind: 'window',
    displayName: 'Kiro @ a',
    status: 'online',
    personalMessage: 'Idle',
    typing: false,
    running: false,
    isSelf: false,
    workflowId: null,
    avatarSeed: 'seed-a',
    lastEventAt: 1,
    ...over,
  };
}

export function user(handle: string, over: Partial<UserPresence> = {}): UserPresence {
  return { handle, status: 'online', pm: '', allowNudges: true, ...over };
}

export function msg(id: string, from: string, to: string, text = 'hi', at = 1): ChatMsg {
  return { id, from, to, text, at };
}

export function status(over: Partial<StatusState['network']> = {}, mode: StatusState['mode'] = 'auto', windowRunning = false): StatusState {
  return {
    mode,
    effective: 'online',
    anyRunning: windowRunning,
    windowRunning,
    network: {
      enabled: true,
      connection: 'connected',
      handle: 'me',
      searchable: false,
      allowNudges: false,
      personalMessage: '',
      lastError: null,
      ...over,
    },
  };
}

export interface FakePort extends HostPort {
  posted: WebviewToHost[];
  emit(msg: HostToWebview): void;
}

export function fakePort(): FakePort {
  const listeners = new Set<(m: HostToWebview) => void>();
  const posted: WebviewToHost[] = [];
  return {
    posted,
    post: (m) => void posted.push(m),
    subscribe(l) {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    emit: (m) => listeners.forEach((l) => l(m)),
  };
}

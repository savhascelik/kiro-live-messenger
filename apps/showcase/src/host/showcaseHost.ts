import { normalizeHandle, sanitizePersonalMessage, serverFrameToWebview } from '@kiro-live-messenger/protocol';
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
import type { SendResult, WebRelayClient } from '../lobby/relayClient';
import type { WebIdentity } from '../lobby/webIdentity';
import type { Attention } from './attention';

export const SIMULATE_PROMPT_MS = 20_000;

export interface ShowcaseHostDeps {
  client: WebRelayClient;
  identity: WebIdentity;
  attention?: Pick<Attention, 'onFrame' | 'requestPermission'>;
  openUrl(target: 'homepage' | 'repository'): void;
  now?: () => number;
  setTimeout?: (fn: () => void, ms: number) => unknown;
  clearTimeout?: (handle: unknown) => void;
}

/**
 * Plays the extension host for the web showcase, including `Auto: Open While Kiro Works` mode and
 * the 20-second "Run Prompt in Kiro (20s)" simulator so visitors can test Focus Shield live.
 */
export function createShowcaseHost(deps: ShowcaseHostDeps): HostPort {
  const { client, identity } = deps;
  const now = deps.now ?? Date.now;
  const schedule = deps.setTimeout ?? ((fn, ms) => setTimeout(fn, ms));
  const cancel = deps.clearTimeout ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
  const listeners = new Set<(msg: HostToWebview) => void>();
  const searches = new Map<string, string>();
  let mode: StatusMode = 'online';
  let simRunning = false;
  let simTimer: unknown = null;
  let settings: UiSettings = { sound: true, notifyKiroFinished: false, demoMode: 'on' };
  let pending: string | null = null;
  let network: NetworkState = {
    enabled: false, connection: 'disabled', handle: identity.handle(), searchable: true, allowNudges: true, personalMessage: '', lastError: null,
  };
  const emit = (msg: HostToWebview): void => listeners.forEach((l) => l(msg));
  const demoActive = (): boolean => settings.demoMode !== 'off';
  const effective = (): EffectiveStatus =>
    mode === 'offline' ? 'offline' : mode === 'busy' ? 'busy' : mode === 'auto' ? (simRunning ? 'online' : 'busy') : 'online';
  const state = (): StatusState => ({ mode, effective: effective(), anyRunning: simRunning, windowRunning: simRunning, network });
  const emitStatus = (): void => emit({ type: 'status', status: state() });
  const emitSettings = (): void => emit({ type: 'settings', settings, demoActive: demoActive() });
  const emitCrew = (): void =>
    emit({
      type: 'crew/snapshot',
      buddies: [
        {
          id: 'window:my-app', kind: 'window', displayName: 'Kiro @ my-app', status: 'online',
          personalMessage: simRunning ? '✍️ Writing code · routes.ts' : 'Waiting for your next prompt',
          typing: simRunning, running: simRunning, isSelf: true, workflowId: null, avatarSeed: 'window:my-app', lastEventAt: now(),
        },
      ],
      activity: { anyRunning: simRunning, windowRunning: simRunning, runningCount: simRunning ? 1 : 0 },
    });
  const notice = (code: NoticeCode, level: 'info' | 'error' = 'error', retryAfterMs: number | null = null): void =>
    emit({ type: 'net/notice', level, code, retryAfterMs });
  const report = (r: SendResult, delivered = false): void => {
    if (!r.ok) notice(r.code, 'error', r.retryAfterMs);
    else if (delivered) notice('delivered', 'info');
  };
  const presence = () => ({
    status: effective() === 'busy' ? ('busy' as const) : ('online' as const), pm: network.personalMessage,
    searchable: network.searchable, allowNudges: network.allowNudges,
  });
  const sync = (): void => {
    const handle = pending ?? network.handle;
    if (network.enabled && !demoActive() && effective() !== 'offline' && handle) {
      client.connect(handle, presence());
      client.setPresence(presence());
    } else {
      client.close();
    }
    emitStatus();
  };
  const stopSim = (finished: boolean): void => {
    if (simTimer !== null) cancel(simTimer);
    simTimer = null;
    if (!simRunning) return;
    simRunning = false;
    if (finished) emit({ type: 'crew/event', event: { kind: 'allFinished', at: now() } });
    emitCrew();
    sync();
  };
  const toggleSim = (forceStart = false): void => {
    if (simRunning && !forceStart) return stopSim(false);
    if (simTimer !== null) cancel(simTimer);
    simRunning = true;
    emitCrew();
    sync();
    simTimer = schedule(() => stopSim(true), SIMULATE_PROMPT_MS);
  };
  const setDemo = (on: boolean): void => {
    settings = { ...settings, demoMode: on ? 'on' : 'off' };
    network = { ...network, enabled: !on };
    emitSettings();
    if (!on) emitCrew();
    sync();
  };

  client.onState((connection) => {
    network = { ...network, connection };
    if (connection === 'reconnecting') notice('connection_lost');
    emitStatus();
  });
  client.onFrame((frame) => {
    if (frame.t === 'welcome') {
      pending = null;
      network = { ...network, handle: frame.handle, lastError: null };
      emitStatus();
    } else if (frame.t === 'hello_error') {
      if (pending) pending = null;
      else if (frame.code === 'key_has_other_handle' || frame.code === 'handle_taken') identity.setHandle(null);
      network = { ...network, handle: identity.handle(), lastError: frame.code };
      notice(frame.code);
      emitStatus();
    }
    deps.attention?.onFrame(frame);
    for (const out of serverFrameToWebview(frame, { selfHandle: network.handle, searchQuery: (id) => searches.get(id) ?? '' })) emit(out);
  });

  const handle = (msg: WebviewToHost): void => {
    switch (msg.type) {
      case 'ready':
        emit({ type: 'init', version: '1.0.0', selfName: 'my-app', settings, demoActive: demoActive() });
        emitCrew();
        return emitStatus();
      case 'crew/simulatePrompt':
        return toggleSim();
      case 'crew/sendPrompt':
        emit({ type: 'crew/promptMessage', buddyId: msg.targetBuddyId, from: 'You', text: msg.text, role: 'user', at: now() });
        toggleSim(true);
        return emit({
          type: 'crew/promptMessage',
          buddyId: msg.targetBuddyId,
          from: 'Kiro @ my-app',
          text: 'Running your prompt in simulated Kiro workspace (20s)...',
          role: 'assistant',
          at: now(),
        });
      case 'settings/setDemo':
        return setDemo(msg.value !== 'off');
      case 'net/optIn':
        deps.attention?.requestPermission();
        return setDemo(false);
      case 'net/signIn': {
        const h = normalizeHandle(msg.handle);
        if (!h) return notice('invalid_handle');
        deps.attention?.requestPermission();
        pending = h;
        network = { ...network, enabled: true, searchable: msg.searchable, allowNudges: msg.allowNudges, lastError: null };
        if (demoActive()) return setDemo(false);
        return sync();
      }
      case 'net/claimHandle': {
        const h = normalizeHandle(msg.handle);
        if (!h) return notice('invalid_handle');
        pending = h;
        return sync();
      }
      case 'status/setMode':
        mode = msg.mode;
        return sync();
      case 'net/setPrefs':
        network = { ...network, searchable: msg.searchable, allowNudges: msg.allowNudges };
        client.setPresence(presence());
        return emitStatus();
      case 'net/setPersonalMessage': {
        const pm = sanitizePersonalMessage(msg.text);
        if (!pm.ok) return notice(pm.reason);
        network = { ...network, personalMessage: pm.text };
        client.setPresence(presence());
        return emitStatus();
      }
      case 'net/sendDm':
        return report(client.dm(msg.to, msg.text));
      case 'net/nudge':
        return report(client.nudge(msg.to), true);
      case 'net/search': {
        const q = msg.query.trim().replace(/^@/, '').toLowerCase();
        const r = client.search(q);
        if (r.ok) searches.set(r.id, q);
        return report(r);
      }
      case 'net/contactAdd':
        return report(client.contactAdd(msg.handle));
      case 'net/contactRespond':
        return report(client.send({ t: 'contact_respond', handle: msg.handle, accept: msg.accept }));
      case 'net/contactRemove':
        return report(client.send({ t: 'contact_remove', handle: msg.handle }));
      case 'net/block':
      case 'net/unblock':
        return report(client.send({ t: msg.type === 'net/block' ? 'block' : 'unblock', handle: msg.handle }));
      case 'settings/set':
        settings = { ...settings, [msg.key]: msg.value };
        return emitSettings();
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

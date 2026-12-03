import { CrewModel, InboxTailer, StreamWatcher, WindowRegistry, messengerPaths, pruneStream } from '@kiro-live-messenger/crew-core';
import type { CrewUiEvent, HostToWebview, NoticeCode } from '@kiro-live-messenger/protocol';
import type { Logger } from '../log';
import type { StatusService } from '../status/statusService';
import { CrewDispatch } from './crewDispatch';
import { kiroCliRunner } from './kiroCliRunner';
import type { KiroCliRunner } from './kiroCliRunner';

export interface DisposableLike {
  dispose(): void;
}

export interface CrewDeps {
  homeDir: string;
  now(): number;
  selfCwd: string | null;
  selfName: string;
  windowId?: string;
  heartbeatMs?: number;
  isTrusted?(): boolean;
  post(msg: HostToWebview): void;
  notice?(level: 'info' | 'error', code: NoticeCode): void;
  openChatInput?(text: string): PromiseLike<void>;
  copyClipboard?(text: string): PromiseLike<void>;
  showInfo?(message: string): PromiseLike<unknown>;
  runCli?: KiroCliRunner;
  status: Pick<StatusService, 'update' | 'tick' | 'noteSelfRunning'>;
  /** Watches matching files in the folder and calls onChange; periodic polling is the fallback. */
  watchFolder(dir: string, onChange: () => void, pattern?: string): DisposableLike;
  log: Logger;
}

/** Tails stream & local inbox, heartbeats window presence, and feeds the panel & status machine. */
export class CrewService {
  private model: CrewModel | null = null;
  private registry: WindowRegistry | null = null;
  private inbox: InboxTailer | null = null;
  private dispatch: CrewDispatch | null = null;
  private watcher: StreamWatcher | null = null;
  private fsWatches: DisposableLike[] = [];
  private tickTimer: NodeJS.Timeout | null = null;
  private pruneTimer: NodeJS.Timeout | null = null;
  private readonly warned = new Set<string>();

  constructor(private readonly deps: CrewDeps) {}

  start(): void {
    const { streamDir, windowsDir, inboxDir } = messengerPaths(this.deps.homeDir);
    const registry = new WindowRegistry({
      windowsDir,
      cwd: this.deps.selfCwd,
      name: this.deps.selfName,
      now: this.deps.now,
      id: this.deps.windowId,
      heartbeatMs: this.deps.heartbeatMs,
    });
    this.registry = registry;
    registry.start();

    const model = new CrewModel({
      now: this.deps.now,
      selfCwd: this.deps.selfCwd,
      selfName: this.deps.selfName,
      selfCwdKeyOverride: registry.cwdKey,
    });
    this.model = model;
    model.setOpenWindows(registry.read(), true);

    const selfLabel = `Kiro @ ${this.deps.selfName}`.slice(0, 80);
    const dispatch = new CrewDispatch({
      inboxDir,
      now: this.deps.now,
      selfCwdKey: registry.cwdKey,
      selfLabel,
      isTrusted: this.deps.isTrusted ?? (() => true),
      cwdForBuddy: (id) => model.cwdForBuddy(id),
      labelForBuddy: (id) => model.snapshot().find((b) => b.id === id)?.displayName ?? id,
      post: this.deps.post,
      notice: this.deps.notice ?? (() => undefined),
      openChatInput: this.deps.openChatInput ?? (() => Promise.reject(new Error('unavailable'))),
      copyClipboard: this.deps.copyClipboard ?? (async () => undefined),
      showInfo: this.deps.showInfo ?? (async () => undefined),
      runCli: this.deps.runCli ?? kiroCliRunner,
    });
    this.dispatch = dispatch;
    const inbox = new InboxTailer(inboxDir, registry.cwdKey, (e) => void dispatch.onInboxEntry(e));
    this.inbox = inbox;
    inbox.start();

    this.pruneTimer = setTimeout(() => {
      try {
        pruneStream(streamDir, this.deps.now());
      } catch {
        this.deps.log.warn('prune_failed');
      }
    }, 0);

    this.watcher = new StreamWatcher({
      streamDir,
      now: this.deps.now,
      onRecords: (records, replay) => {
        this.emit(model.apply(records, replay));
        this.deps.status.update(model.activity());
      },
      onError: (code) => {
        if (this.warned.has(code)) return;
        this.warned.add(code);
        this.deps.log.warn('watch_error', { code });
      },
    });
    this.watcher.start();

    const watch = (dir: string, fn: () => void, pattern?: string): void => {
      try {
        this.fsWatches.push(this.deps.watchFolder(dir, fn, pattern));
      } catch {
        this.deps.log.warn('fs_watcher_failed');
      }
    };
    watch(streamDir, () => this.watcher?.notifyChanged());
    watch(windowsDir, () => this.refreshOpenWindows(), '*.json');
    watch(inboxDir, () => this.inbox?.poll(), '*.jsonl');

    this.tickTimer = setInterval(() => {
      this.refreshOpenWindows();
      this.inbox?.poll();
      this.emit(model.tick());
      this.deps.status.update(model.activity());
      this.deps.status.tick();
    }, 1000);
    this.tickTimer.unref?.();
    this.publishSnapshot();
  }

  sendPrompt(targetBuddyId: string, text: string, mode: 'chat' | 'cli'): Promise<void> {
    return this.dispatch ? this.dispatch.sendPrompt(targetBuddyId, text, mode) : Promise.resolve();
  }

  notifyChanged(): void {
    this.watcher?.notifyChanged();
    this.refreshOpenWindows();
    this.inbox?.poll();
  }

  dispose(): void {
    if (this.tickTimer) clearInterval(this.tickTimer);
    if (this.pruneTimer) clearTimeout(this.pruneTimer);
    this.watcher?.stop();
    this.registry?.dispose();
    this.fsWatches.forEach((w) => w.dispose());
    this.fsWatches = [];
    this.tickTimer = this.pruneTimer = null;
    this.watcher = this.registry = this.inbox = this.dispatch = null;
  }

  private refreshOpenWindows(): void {
    if (!this.model || !this.registry) return;
    const events = this.model.setOpenWindows(this.registry.read(), false);
    if (events.length > 0) this.emit(events);
    else this.publishSnapshot();
  }

  private emit(events: CrewUiEvent[]): void {
    for (const event of events) this.deps.post({ type: 'crew/event', event });
    this.publishSnapshot();
  }

  private publishSnapshot(): void {
    if (!this.model) return;
    const buddies = this.model.snapshot();
    if (buddies.some((b) => b.isSelf && b.running)) this.deps.status.noteSelfRunning();
    this.deps.post({ type: 'crew/snapshot', buddies, activity: this.model.activity() });
  }
}

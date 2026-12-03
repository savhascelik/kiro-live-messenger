import { CrewModel, StreamWatcher, messengerPaths, pruneStream } from '@kiro-live-messenger/crew-core';
import type { CrewUiEvent, HostToWebview } from '@kiro-live-messenger/protocol';
import type { Logger } from '../log';
import type { StatusService } from '../status/statusService';

export interface DisposableLike {
  dispose(): void;
}

export interface CrewDeps {
  homeDir: string;
  now(): number;
  selfCwd: string | null;
  selfName: string;
  post(msg: HostToWebview): void;
  status: Pick<StatusService, 'update' | 'tick' | 'noteSelfRunning'>;
  /** Watches `*.jsonl` in the folder and calls onChange; the stream watcher is the fallback. */
  watchFolder(dir: string, onChange: () => void): DisposableLike;
  log: Logger;
}

/** Tails the own stream folder, keeps the crew model and feeds the panel and the status machine. */
export class CrewService {
  private model: CrewModel | null = null;
  private watcher: StreamWatcher | null = null;
  private fsWatch: DisposableLike | null = null;
  private tickTimer: NodeJS.Timeout | null = null;
  private pruneTimer: NodeJS.Timeout | null = null;
  private readonly warned = new Set<string>();

  constructor(private readonly deps: CrewDeps) {}

  start(): void {
    const { streamDir } = messengerPaths(this.deps.homeDir);
    const model = new CrewModel({ now: this.deps.now, selfCwd: this.deps.selfCwd, selfName: this.deps.selfName });
    this.model = model;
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
    try {
      this.fsWatch = this.deps.watchFolder(streamDir, () => this.watcher?.notifyChanged());
    } catch {
      this.deps.log.warn('fs_watcher_failed');
    }
    this.tickTimer = setInterval(() => {
      this.emit(model.tick());
      this.deps.status.update(model.activity());
      this.deps.status.tick();
    }, 1000);
    this.tickTimer.unref?.();
    this.publishSnapshot();
  }

  notifyChanged(): void {
    this.watcher?.notifyChanged();
  }

  dispose(): void {
    if (this.tickTimer) clearInterval(this.tickTimer);
    if (this.pruneTimer) clearTimeout(this.pruneTimer);
    this.watcher?.stop();
    this.fsWatch?.dispose();
    this.tickTimer = this.pruneTimer = null;
    this.watcher = null;
    this.fsWatch = null;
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
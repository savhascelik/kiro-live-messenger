import fs from 'node:fs';
import type { StreamRecord } from '@kiro-live-messenger/protocol';
import { FileTailer } from './tail';
import type { TailResult } from './tail';

export interface StreamWatcherOptions {
  streamDir: string;
  now: () => number;
  onRecords: (records: StreamRecord[], replay: boolean) => void;
  onError?: (code: string) => void;
  watch?: typeof fs.watch;
  pollMs?: number;
  replayWindowMs?: number;
}

const DEBOUNCE_MS = 50;

export class StreamWatcher {
  private readonly tailer: FileTailer;
  private watcher: fs.FSWatcher | null = null;
  private pollTimer: NodeJS.Timeout | null = null;
  private debounce: NodeJS.Timeout | null = null;
  private scanning = false;
  private rescan = false;
  private running = false;
  private watchFailed = false;

  constructor(private readonly opts: StreamWatcherOptions) {
    this.tailer = new FileTailer(opts.streamDir);
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    if (fs.existsSync(this.opts.streamDir)) {
      this.emit(this.tailer.prime(this.opts.now(), this.opts.replayWindowMs ?? 3_600_000), true);
    }
    this.tryWatch();
    this.pollTimer = setInterval(() => {
      this.tryWatch();
      this.scan();
    }, this.opts.pollMs ?? 2000);
    this.pollTimer.unref?.();
  }

  notifyChanged(): void {
    if (!this.running) return;
    if (this.debounce) clearTimeout(this.debounce);
    this.debounce = setTimeout(() => {
      this.debounce = null;
      this.scan();
    }, DEBOUNCE_MS);
    this.debounce.unref?.();
  }

  stop(): void {
    this.running = false;
    if (this.pollTimer) clearInterval(this.pollTimer);
    if (this.debounce) clearTimeout(this.debounce);
    this.pollTimer = null;
    this.debounce = null;
    this.closeWatcher();
  }

  private scan(): void {
    if (this.scanning) {
      this.rescan = true;
      return;
    }
    this.scanning = true;
    try {
      do {
        this.rescan = false;
        this.emit(this.tailer.scan(), false);
      } while (this.rescan && this.running);
    } finally {
      this.scanning = false;
    }
  }

  private emit(result: TailResult, replay: boolean): void {
    for (const code of new Set(result.errors)) this.opts.onError?.(code);
    if (result.records.length > 0) this.opts.onRecords(result.records, replay);
  }

  private tryWatch(): void {
    if (this.watcher || !this.running || !fs.existsSync(this.opts.streamDir)) return;
    try {
      const real = fs.realpathSync.native(this.opts.streamDir);
      const watcher = (this.opts.watch ?? fs.watch)(real, { persistent: false }, () => this.notifyChanged());
      watcher.on('error', () => {
        this.closeWatcher();
        this.reportWatchFailure();
      });
      this.watcher = watcher;
      this.watchFailed = false;
    } catch {
      this.reportWatchFailure();
    }
  }

  private reportWatchFailure(): void {
    if (this.watchFailed) return;
    this.watchFailed = true;
    this.opts.onError?.('watch_failed');
  }

  private closeWatcher(): void {
    try {
      this.watcher?.close();
    } catch {
      // ignore
    }
    this.watcher = null;
  }
}

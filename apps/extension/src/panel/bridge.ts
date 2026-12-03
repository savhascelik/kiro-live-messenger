import { isHostToWebview } from '@kiro-live-messenger/protocol';
import type { HostToWebview } from '@kiro-live-messenger/protocol';
import type { Logger } from '../log';

export interface PostTarget {
  post(message: HostToWebview): void;
}

export interface BridgeDeps {
  log: Logger;
  now(): number;
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

const QUEUE_CAP = 200;
const SNAPSHOT_GAP_MS = 250;
const REPLAY_ORDER = ['init', 'setup', 'settings', 'status', 'crew/snapshot', 'net/contacts', 'net/directory'] as const;
type Replayable = (typeof REPLAY_ORDER)[number];

function isReplayable(type: string): type is Replayable {
  return (REPLAY_ORDER as readonly string[]).includes(type);
}

/**
 * Host side of the webview bridge. Validates every outgoing message, keeps the latest state
 * message of each replayable type, queues events until the webview posts `ready`, and sends
 * `crew/snapshot` at most every 250 ms and only when it changed.
 */
export class PanelBridge {
  private target: PostTarget | null = null;
  private ready = false;
  private readonly latest = new Map<Replayable, HostToWebview>();
  private queue: HostToWebview[] = [];
  private lastSnapshotJson = '';
  private lastSnapshotAt = 0;
  private pendingSnapshot: HostToWebview | null = null;
  private snapshotTimer: unknown = null;

  constructor(private readonly deps: BridgeDeps) {}

  attach(target: PostTarget): void {
    this.target = target;
    this.ready = false;
    this.lastSnapshotJson = '';
  }

  detach(): void {
    this.target = null;
    this.ready = false;
  }

  markReady(): void {
    if (!this.target) return;
    this.ready = true;
    for (const type of REPLAY_ORDER) {
      const msg = this.latest.get(type);
      if (!msg) continue;
      if (type === 'crew/snapshot') this.flushSnapshot(msg, JSON.stringify(msg));
      else this.send(msg);
    }
    const queued = this.queue;
    this.queue = [];
    for (const msg of queued) this.send(msg);
  }

  post(msg: HostToWebview): void {
    if (!isHostToWebview(msg)) {
      this.deps.log.warn('bridge_drop', { type: String((msg as { type?: unknown } | null)?.type ?? 'unknown') });
      return;
    }
    if (isReplayable(msg.type)) this.latest.set(msg.type, msg);
    if (msg.type === 'crew/snapshot') return this.postSnapshot(msg);
    if (this.ready) return this.send(msg);
    if (isReplayable(msg.type)) return;
    this.queue.push(msg);
    if (this.queue.length > QUEUE_CAP) this.queue.shift();
  }

  private postSnapshot(msg: HostToWebview): void {
    if (!this.ready) return;
    const json = JSON.stringify(msg);
    if (json === this.lastSnapshotJson) return;
    const wait = this.lastSnapshotAt + SNAPSHOT_GAP_MS - this.deps.now();
    if (wait <= 0) return this.flushSnapshot(msg, json);
    this.pendingSnapshot = msg;
    if (this.snapshotTimer !== null) return;
    this.snapshotTimer = this.deps.setTimeout(() => {
      this.snapshotTimer = null;
      const pending = this.pendingSnapshot;
      this.pendingSnapshot = null;
      if (!pending || !this.ready) return;
      const pendingJson = JSON.stringify(pending);
      if (pendingJson !== this.lastSnapshotJson) this.flushSnapshot(pending, pendingJson);
    }, wait);
  }

  private flushSnapshot(msg: HostToWebview, json: string): void {
    this.lastSnapshotJson = json;
    this.lastSnapshotAt = this.deps.now();
    this.send(msg);
  }

  private send(msg: HostToWebview): void {
    try {
      this.target?.post(msg);
    } catch {
      this.deps.log.warn('bridge_post_failed');
    }
  }
}
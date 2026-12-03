import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { writeFileAtomic } from '@kiro-live-messenger/crew-core';

export const LEADER_STALE_MS = 60_000;
const HEARTBEAT_MS = 25_000;

export interface WindowLeaderDeps {
  homeDir: string;
  focused(): boolean;
  now?: () => number;
  id?: string;
  heartbeatMs?: number;
}

interface LeaderRecord {
  id: string;
  at: number;
}

function isLeaderRecord(v: unknown): v is LeaderRecord {
  if (typeof v !== 'object' || v === null) return false;
  const r = v as Record<string, unknown>;
  return typeof r['id'] === 'string' && r['id'].length > 0 && typeof r['at'] === 'number' && Number.isFinite(r['at']);
}

/**
 * Coordinates multiple open Kiro IDE windows via `<homeDir>/.kiro/kiro-live-messenger/active-window.json`
 * so only one leader window ever surfaces IDE notifications or auto-reveals the Messenger panel.
 */
export class WindowLeader {
  readonly id: string;
  readonly filePath: string;
  private readonly now: () => number;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly deps: WindowLeaderDeps) {
    this.id = deps.id ?? crypto.randomUUID();
    this.now = deps.now ?? Date.now;
    this.filePath = path.join(deps.homeDir, '.kiro', 'kiro-live-messenger', 'active-window.json');
  }

  init(): void {
    if (this.deps.focused()) {
      this.claim();
    } else {
      const cur = this.read();
      if (!cur || this.now() - cur.at > LEADER_STALE_MS) this.claim();
    }
    const ms = this.deps.heartbeatMs ?? HEARTBEAT_MS;
    if (ms > 0) {
      this.timer = setInterval(() => {
        if (this.deps.focused() || this.read()?.id === this.id) this.claim();
      }, ms);
      this.timer.unref?.();
    }
  }

  onFocusChange(focused: boolean): void {
    if (focused) this.claim();
  }

  isLeader(): boolean {
    if (this.deps.focused()) {
      this.claim();
      return true;
    }
    const cur = this.read();
    if (cur?.id === this.id) return true;
    if (!cur || this.now() - cur.at > LEADER_STALE_MS) {
      this.claim();
      return true;
    }
    return false;
  }

  claim(): void {
    // Atomic, so another window never reads a half-written record and steals leadership.
    writeFileAtomic(this.filePath, JSON.stringify({ id: this.id, at: this.now() }));
  }

  dispose(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    try {
      if (this.read()?.id === this.id) fs.rmSync(this.filePath, { force: true });
    } catch {
      /* ignore */
    }
  }

  private read(): LeaderRecord | null {
    try {
      const parsed: unknown = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
      return isLeaderRecord(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
}

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pruneTempFiles, writeFileAtomic } from '../fsAtomic';
import { cwdKeyOf } from '../model/session';

export const WINDOW_HEARTBEAT_MS = 8000;
export const WINDOW_STALE_MS = 25_000;

export interface OpenWindowEntry {
  id: string;
  cwd: string | null;
  cwdKey: string;
  name: string;
  updatedAt: number;
}

export interface WindowRegistryOptions {
  windowsDir: string;
  cwd: string | null;
  name: string;
  now: () => number;
  id?: string;
  heartbeatMs?: number;
}

export function safeWindowId(id: string): string {
  const clean = id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return clean || 'win';
}

export function windowCwdKey(cwd: string | null, id: string): string {
  return cwd && cwd.trim() !== '' ? cwdKeyOf(cwd) : `no-folder-${safeWindowId(id).toLowerCase()}`;
}

function isOpenWindowEntry(v: unknown): v is OpenWindowEntry {
  if (typeof v !== 'object' || v === null) return false;
  const r = v as Record<string, unknown>;
  return (
    typeof r['id'] === 'string' &&
    r['id'].length > 0 &&
    (r['cwd'] === null || typeof r['cwd'] === 'string') &&
    typeof r['cwdKey'] === 'string' &&
    r['cwdKey'].length > 0 &&
    typeof r['name'] === 'string' &&
    r['name'].length > 0 &&
    typeof r['updatedAt'] === 'number' &&
    Number.isFinite(r['updatedAt'])
  );
}

export function writeWindowPresence(windowsDir: string, entry: OpenWindowEntry): void {
  writeFileAtomic(path.join(windowsDir, `${safeWindowId(entry.id)}.json`), JSON.stringify(entry));
}

export function removeWindowPresence(windowsDir: string, id: string): void {
  try {
    fs.rmSync(path.join(windowsDir, `${safeWindowId(id)}.json`), { force: true });
  } catch {
    /* ignore */
  }
}

/**
 * Reads active open-window files and prunes entries older than 25 s. A file that does not parse
 * is only removed once it is that old too, so a reader never deletes a live window's file.
 */
export function readOpenWindows(windowsDir: string, now: number): OpenWindowEntry[] {
  if (!fs.existsSync(windowsDir)) return [];
  const out: OpenWindowEntry[] = [];
  let names: string[];
  try {
    names = fs.readdirSync(windowsDir);
  } catch {
    return [];
  }
  for (const name of names) {
    if (!name.endsWith('.json')) continue;
    const file = path.join(windowsDir, name);
    try {
      const parsed: unknown = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (!isOpenWindowEntry(parsed) || now - parsed.updatedAt > WINDOW_STALE_MS) {
        fs.rmSync(file, { force: true });
        continue;
      }
      out.push(parsed);
    } catch {
      try {
        if (now - fs.statSync(file).mtimeMs > WINDOW_STALE_MS) fs.rmSync(file, { force: true });
      } catch {
        /* ignore */
      }
    }
  }
  pruneTempFiles(windowsDir, now, WINDOW_STALE_MS);
  return out;
}

export class WindowRegistry {
  readonly id: string;
  readonly cwdKey: string;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly opts: WindowRegistryOptions) {
    this.id = safeWindowId(opts.id ?? crypto.randomUUID());
    this.cwdKey = windowCwdKey(opts.cwd, this.id);
  }

  start(): void {
    this.heartbeat();
    const ms = this.opts.heartbeatMs ?? WINDOW_HEARTBEAT_MS;
    if (ms > 0 && this.timer === null) {
      this.timer = setInterval(() => this.heartbeat(), ms);
      this.timer.unref?.();
    }
  }

  heartbeat(): void {
    writeWindowPresence(this.opts.windowsDir, {
      id: this.id,
      cwd: this.opts.cwd,
      cwdKey: this.cwdKey,
      name: this.opts.name.slice(0, 60) || 'workspace',
      updatedAt: this.opts.now(),
    });
  }

  read(): OpenWindowEntry[] {
    return readOpenWindows(this.opts.windowsDir, this.opts.now());
  }

  dispose(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    removeWindowPresence(this.opts.windowsDir, this.id);
  }
}

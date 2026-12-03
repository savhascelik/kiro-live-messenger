import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { redactSecrets } from '@kiro-live-messenger/protocol';
import { writeFileAtomic } from '../fsAtomic';

export type InboxEntry =
  | { id: string; kind: 'prompt'; fromCwdKey: string; fromName: string; text: string; at: number }
  | { id: string; kind: 'ack'; fromCwdKey: string; fromName: string; detail: string; at: number };

const MAX_INBOX_LINES = 60;
const KEEP_INBOX_LINES = 30;
const MAX_SEEN = 500; // well above MAX_INBOX_LINES, so every line still in the file is remembered

export function cwdKeyFromBuddyId(buddyId: string): string | null {
  return buddyId.startsWith('window:') && buddyId.length > 7 ? buddyId.slice(7) : null;
}

export function inboxFileFor(inboxDir: string, cwdKey: string): string {
  const slug = cwdKey.replace(/[^a-z0-9_-]+/gi, '_').replace(/^_+|_+$/g, '').slice(-28) || 'win';
  const hash = crypto.createHash('sha256').update(cwdKey).digest('hex').slice(0, 12);
  return path.join(inboxDir, `${slug}-${hash}.jsonl`);
}

function isInboxEntry(v: unknown): v is InboxEntry {
  if (typeof v !== 'object' || v === null) return false;
  const r = v as Record<string, unknown>;
  if (typeof r['id'] !== 'string' || typeof r['fromCwdKey'] !== 'string' || typeof r['fromName'] !== 'string') return false;
  if (typeof r['at'] !== 'number' || !Number.isFinite(r['at'])) return false;
  if (r['kind'] === 'prompt') return typeof r['text'] === 'string' && r['text'].length > 0 && r['text'].length <= 1000;
  if (r['kind'] === 'ack') return typeof r['detail'] === 'string' && r['detail'].length > 0 && r['detail'].length <= 400;
  return false;
}

/** Appends one redacted IPC entry to the target window's local inbox file and caps size. */
export function appendInboxEntry(inboxDir: string, targetCwdKey: string, entry: InboxEntry): boolean {
  try {
    fs.mkdirSync(inboxDir, { recursive: true });
    const file = inboxFileFor(inboxDir, targetCwdKey);
    const safe: InboxEntry =
      entry.kind === 'prompt'
        ? { ...entry, text: redactSecrets(entry.text).slice(0, 1000) }
        : { ...entry, detail: redactSecrets(entry.detail).slice(0, 400) };
    fs.appendFileSync(file, `${JSON.stringify(safe)}\n`, 'utf8');
    capFile(file);
    return true;
  } catch {
    return false;
  }
}

function capFile(file: string): void {
  try {
    const raw = fs.readFileSync(file, 'utf8');
    const lines = raw.split('\n').filter(Boolean);
    if (lines.length <= MAX_INBOX_LINES) return;
    writeFileAtomic(file, `${lines.slice(-KEEP_INBOX_LINES).join('\n')}\n`);
  } catch {
    /* ignore */
  }
}

/**
 * Tails a window's own local inbox file from the moment `start()` is called. Ids already in the
 * file at start are remembered, so when another window caps (rewrites) the file and the offset
 * resets, old prompts are never delivered again.
 */
export class InboxTailer {
  private readonly file: string;
  private offset = 0;
  private readonly seen = new Set<string>();

  constructor(
    inboxDir: string,
    cwdKey: string,
    private readonly onEntry: (entry: InboxEntry) => void,
  ) {
    this.file = inboxFileFor(inboxDir, cwdKey);
  }

  start(): void {
    try {
      const buf = fs.existsSync(this.file) ? fs.readFileSync(this.file) : Buffer.alloc(0);
      this.offset = buf.length;
      for (const line of buf.toString('utf8').split('\n')) this.remember(line);
    } catch {
      this.offset = 0;
    }
  }
  private remember(line: string): void {
    try {
      const parsed: unknown = JSON.parse(line);
      if (isInboxEntry(parsed)) this.mark(parsed.id);
    } catch {
      /* not an entry */
    }
  }
  private mark(id: string): void {
    this.seen.add(id);
    if (this.seen.size > MAX_SEEN) this.seen.delete(this.seen.values().next().value as string);
  }

  poll(): void {
    if (!fs.existsSync(this.file)) {
      this.offset = 0;
      return;
    }
    try {
      const buf = fs.readFileSync(this.file);
      if (buf.length < this.offset) this.offset = 0; // file was capped/rewritten
      if (buf.length === this.offset) return;
      const chunk = buf.subarray(this.offset).toString('utf8');
      const lastNl = chunk.lastIndexOf('\n');
      if (lastNl < 0) return;
      this.offset += Buffer.byteLength(chunk.slice(0, lastNl + 1), 'utf8');
      for (const line of chunk.slice(0, lastNl).split('\n')) {
        if (!line.trim()) continue;
        try {
          const parsed: unknown = JSON.parse(line);
          if (!isInboxEntry(parsed) || this.seen.has(parsed.id)) continue;
          this.mark(parsed.id);
          this.onEntry(parsed);
        } catch {
          /* skip malformed line */
        }
      }
    } catch {
      /* ignore transient read error */
    }
  }
}

import fs from 'node:fs';
import path from 'node:path';
import { parseStreamLine } from '@kiro-live-messenger/protocol';
import type { StreamRecord } from '@kiro-live-messenger/protocol';

const CHUNK_BYTES = 1024 * 1024;
const REPLAY_TAIL_BYTES = 256 * 1024;
const MAX_LINE_BYTES = 64 * 1024;

export interface TailResult {
  records: StreamRecord[];
  errors: string[];
}

interface FileState {
  offset: number;
  partial: Buffer;
  skipping: boolean; // dropping bytes up to the next newline
}

export class FileTailer {
  private readonly files = new Map<string, FileState>();

  constructor(private readonly dir: string) {}

  /** Initial pass: recent files are replayed from their tail, older files are skipped. */
  prime(now: number, replayWindowMs: number): TailResult {
    const result: TailResult = { records: [], errors: [] };
    for (const name of this.listFiles(result)) {
      try {
        const st = fs.statSync(path.join(this.dir, name));
        const recent = st.mtimeMs >= now - replayWindowMs;
        const start = recent ? Math.max(0, st.size - REPLAY_TAIL_BYTES) : st.size;
        this.files.set(name, { offset: start, partial: Buffer.alloc(0), skipping: recent && start > 0 });
      } catch {
        result.errors.push('read_failed');
      }
    }
    return this.scan(result);
  }

  /** Reads everything new. Files not seen before are read from byte 0. */
  scan(into?: TailResult): TailResult {
    const result = into ?? { records: [], errors: [] };
    const names = this.listFiles(result);
    for (const name of [...this.files.keys()]) if (!names.includes(name)) this.files.delete(name);
    for (const name of names) {
      try {
        this.readFile(name, result.records);
      } catch {
        result.errors.push('read_failed');
      }
    }
    result.records.sort((a, b) => a.at - b.at);
    return result;
  }

  private listFiles(result: TailResult): string[] {
    try {
      return fs.readdirSync(this.dir).filter((n) => n.endsWith('.jsonl'));
    } catch (err) {
      if ((err as { code?: string }).code !== 'ENOENT') result.errors.push('read_failed');
      return [];
    }
  }

  private readFile(name: string, out: StreamRecord[]): void {
    const file = path.join(this.dir, name);
    const size = fs.statSync(file).size;
    let state = this.files.get(name);
    if (!state) {
      state = { offset: 0, partial: Buffer.alloc(0), skipping: false };
      this.files.set(name, state);
    }
    if (size < state.offset) state = { offset: 0, partial: Buffer.alloc(0), skipping: false };
    this.files.set(name, state);
    if (size === state.offset) return;
    const fd = fs.openSync(file, 'r');
    try {
      while (state.offset < size) {
        const buf = Buffer.alloc(Math.min(CHUNK_BYTES, size - state.offset));
        const read = fs.readSync(fd, buf, 0, buf.length, state.offset);
        if (read <= 0) break;
        state.offset += read;
        consume(state, buf.subarray(0, read), out);
      }
    } finally {
      fs.closeSync(fd);
    }
  }
}

function consume(state: FileState, chunk: Buffer, out: StreamRecord[]): void {
  let data = state.partial.length > 0 ? Buffer.concat([state.partial, chunk]) : chunk;
  let nl = data.indexOf(0x0a);
  while (nl !== -1) {
    const line = data.subarray(0, nl);
    if (state.skipping) state.skipping = false;
    else if (line.length <= MAX_LINE_BYTES) {
      const record = parseStreamLine(line.toString('utf8').replace(/\r$/, ''));
      if (record) out.push(record);
    }
    data = data.subarray(nl + 1);
    nl = data.indexOf(0x0a);
  }
  if (data.length > MAX_LINE_BYTES) {
    state.skipping = true;
    state.partial = Buffer.alloc(0);
  } else {
    state.partial = Buffer.from(data);
  }
}

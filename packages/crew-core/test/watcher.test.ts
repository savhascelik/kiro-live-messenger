import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StreamRecord } from '@kiro-live-messenger/protocol';
import { StreamWatcher } from '../src/stream/watcher';
import { cleanup, line, rec, tempHome } from './helpers';

let dir: string;
beforeEach(() => {
  dir = tempHome();
});
afterEach(() => {
  vi.useRealTimers();
  cleanup(dir);
});

function make(streamDir: string, extra: Partial<ConstructorParameters<typeof StreamWatcher>[0]> = {}) {
  const batches: { records: StreamRecord[]; replay: boolean }[] = [];
  const errors: string[] = [];
  const w = new StreamWatcher({
    streamDir,
    now: Date.now,
    onRecords: (records, replay) => batches.push({ records, replay }),
    onError: (c) => errors.push(c),
    ...extra,
  });
  return { w, batches, errors };
}

describe('StreamWatcher', () => {
  it('replays recent files once, then delivers live records after notifyChanged', () => {
    vi.useFakeTimers();
    const f = path.join(dir, 's.jsonl');
    fs.writeFileSync(f, line(rec.stop(1, 's')));
    const { w, batches } = make(dir, { watch: (() => ({ on() {}, close() {} })) as never });
    w.start();
    expect(batches).toEqual([{ records: [expect.objectContaining({ at: 1 })], replay: true }]);
    fs.appendFileSync(f, line(rec.stop(2, 's')));
    w.notifyChanged();
    w.notifyChanged();
    vi.advanceTimersByTime(60);
    expect(batches).toHaveLength(2);
    expect(batches[1]).toMatchObject({ replay: false });
    w.stop();
  });

  it('does not create a missing stream folder and picks it up later via the poll', () => {
    vi.useFakeTimers();
    const target = path.join(dir, 'stream');
    const { w, batches } = make(target, { pollMs: 100, watch: (() => ({ on() {}, close() {} })) as never });
    w.start();
    expect(fs.existsSync(target)).toBe(false);
    fs.mkdirSync(target);
    fs.writeFileSync(path.join(target, 'n.jsonl'), line(rec.stop(5, 'n')));
    vi.advanceTimersByTime(150);
    expect(batches).toHaveLength(1);
    expect(batches[0]).toMatchObject({ replay: false });
    w.stop();
  });

  it('falls back to the poll when fs.watch throws and reports it once', () => {
    vi.useFakeTimers();
    const throwing = (() => {
      throw new Error('boom');
    }) as never;
    const { w, batches, errors } = make(dir, { pollMs: 100, watch: throwing });
    w.start();
    fs.writeFileSync(path.join(dir, 's.jsonl'), line(rec.stop(3, 's')));
    vi.advanceTimersByTime(350);
    expect(errors).toEqual(['watch_failed']);
    expect(batches.flatMap((b) => b.records)).toHaveLength(1);
    w.stop();
  });

  it('stop clears timers', () => {
    vi.useFakeTimers();
    const { w } = make(dir, { watch: (() => ({ on() {}, close() {} })) as never });
    w.start();
    w.stop();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('sees a real fs.watch event on the resolved folder', async () => {
    const { w, batches } = make(dir, { pollMs: 60_000 });
    w.start();
    fs.writeFileSync(path.join(dir, 'live.jsonl'), line(rec.stop(4, 'live')));
    const deadline = Date.now() + 2000;
    while (batches.length === 0 && Date.now() < deadline) await new Promise((r) => setTimeout(r, 25));
    w.stop();
    expect(batches[0]?.records[0]).toMatchObject({ sessionId: 'live' });
  });
});

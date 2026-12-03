import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FileTailer } from '../src/stream/tail';
import { cleanup, line, rec, tempHome } from './helpers';

let dir: string;
beforeEach(() => {
  dir = tempHome();
});
afterEach(() => cleanup(dir));

const file = (n: string) => path.join(dir, n);

describe('FileTailer', () => {
  it('reads new files from byte 0 and only the delta afterwards', () => {
    const t = new FileTailer(dir);
    fs.writeFileSync(file('a.jsonl'), line(rec.stop(1, 'a')));
    expect(t.scan().records).toHaveLength(1);
    expect(t.scan().records).toHaveLength(0);
    fs.appendFileSync(file('a.jsonl'), line(rec.stop(2, 'a')));
    expect(t.scan().records.map((r) => r.at)).toEqual([2]);
  });

  it('buffers a partial line until it completes', () => {
    const t = new FileTailer(dir);
    const full = line(rec.tool(5, 'a', 'fs_write'));
    fs.writeFileSync(file('a.jsonl'), full.slice(0, 20));
    expect(t.scan().records).toHaveLength(0);
    fs.appendFileSync(file('a.jsonl'), full.slice(20));
    expect(t.scan().records).toHaveLength(1);
  });

  it('keeps multi-byte characters that straddle two reads', () => {
    const t = new FileTailer(dir);
    const full = Buffer.from(line({ ...rec.file(5, 'a', 'çalış-ğüşi.ts') }));
    const cut = full.indexOf(0xc3) + 1;
    fs.writeFileSync(file('a.jsonl'), full.subarray(0, cut));
    t.scan();
    fs.appendFileSync(file('a.jsonl'), full.subarray(cut));
    expect(t.scan().records[0]).toMatchObject({ filePath: 'çalış-ğüşi.ts' });
  });

  it('resets the offset when the file is truncated', () => {
    const t = new FileTailer(dir);
    fs.writeFileSync(file('a.jsonl'), line(rec.stop(1, 'a')) + line(rec.stop(2, 'a')));
    expect(t.scan().records).toHaveLength(2);
    fs.writeFileSync(file('a.jsonl'), line(rec.stop(3, 'a')));
    expect(t.scan().records.map((r) => r.at)).toEqual([3]);
  });

  it('skips bad and oversized lines', () => {
    const t = new FileTailer(dir);
    const big = JSON.stringify({ ...rec.stop(9, 'a'), pad: 'x'.repeat(70_000) }) + '\n';
    fs.writeFileSync(file('a.jsonl'), 'not json\n' + big + line(rec.stop(1, 'a')));
    expect(t.scan().records.map((r) => r.at)).toEqual([1]);
  });

  it('ignores other extensions and a missing folder', () => {
    fs.writeFileSync(file('x.txt'), line(rec.stop(1, 'a')));
    expect(new FileTailer(dir).scan().records).toHaveLength(0);
    expect(new FileTailer(file('nope')).scan()).toEqual({ records: [], errors: [] });
  });

  it('prime replays recent files from their tail and skips old ones', () => {
    const now = Date.now();
    fs.writeFileSync(file('new.jsonl'), line(rec.stop(1, 'n')));
    fs.writeFileSync(file('old.jsonl'), line(rec.stop(2, 'o')));
    const old = new Date(now - 2 * 3_600_000);
    fs.utimesSync(file('old.jsonl'), old, old);
    const t = new FileTailer(dir);
    expect(t.prime(now, 3_600_000).records.map((r) => r.sessionId)).toEqual(['n']);
    fs.appendFileSync(file('old.jsonl'), line(rec.stop(3, 'o')));
    expect(t.scan().records.map((r) => r.at)).toEqual([3]);
  });

  it('prime drops the first partial line when it starts mid-file', () => {
    const filler = line({ ...rec.stop(1, 'a'), cwd: 'x'.repeat(900) });
    fs.writeFileSync(file('a.jsonl'), filler.repeat(400) + line(rec.stop(7, 'a')));
    const got = new FileTailer(dir).prime(Date.now(), 3_600_000).records;
    expect(got.length).toBeGreaterThan(1);
    expect(got.length).toBeLessThan(401);
    expect(got[got.length - 1]).toMatchObject({ at: 7 });
  });
});

import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { pruneStream } from '../src/stream/prune';
import { cleanup, tempHome } from './helpers';

let dir: string;
beforeEach(() => {
  dir = tempHome();
});
afterEach(() => cleanup(dir));

const DAY = 86_400_000;
function touch(name: string, ageMs: number, now: number): void {
  const f = path.join(dir, name);
  fs.writeFileSync(f, 'x\n');
  const t = new Date(now - ageMs);
  fs.utimesSync(f, t, t);
}

describe('pruneStream', () => {
  it('deletes files older than 7 days', () => {
    const now = Date.now();
    touch('old.jsonl', 8 * DAY, now);
    touch('new.jsonl', DAY, now);
    touch('keep.txt', 30 * DAY, now);
    expect(pruneStream(dir, now)).toEqual({ deleted: 1 });
    expect(fs.readdirSync(dir).sort()).toEqual(['keep.txt', 'new.jsonl']);
  });

  it('keeps only the newest maxFiles', () => {
    const now = Date.now();
    for (let i = 0; i < 5; i++) touch(`f${i}.jsonl`, i * 1000, now);
    expect(pruneStream(dir, now, { maxFiles: 2 })).toEqual({ deleted: 3 });
    expect(fs.readdirSync(dir).sort()).toEqual(['f0.jsonl', 'f1.jsonl']);
  });

  it('tolerates a missing folder', () => {
    expect(pruneStream(path.join(dir, 'nope'), Date.now())).toEqual({ deleted: 0 });
  });
});

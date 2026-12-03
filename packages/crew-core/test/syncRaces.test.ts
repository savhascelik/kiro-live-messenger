import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { InboxTailer, WINDOW_STALE_MS, appendInboxEntry, inboxFileFor, messengerPaths, readOpenWindows, writeFileAtomic, writeWindowPresence } from '../src';
import type { InboxEntry } from '../src';
import { cleanup, tempHome } from './helpers';

let home: string;
beforeEach(() => {
  home = tempHome();
});
afterEach(() => cleanup(home));

const prompt = (id: string, at = 1): InboxEntry => ({ id, kind: 'prompt', fromCwdKey: 'e:/a', fromName: 'Kiro @ a', text: `p ${id}`, at });

describe('window registry races', () => {
  it('never deletes a live window file that a reader caught half written', () => {
    const { windowsDir } = messengerPaths(home);
    const now = Date.now();
    writeWindowPresence(windowsDir, { id: 'live', cwd: 'E:\\a', cwdKey: 'e:/a', name: 'a', updatedAt: now });
    const partial = path.join(windowsDir, 'other.json');
    fs.writeFileSync(partial, '{"id":"oth');
    expect(readOpenWindows(windowsDir, now).map((w) => w.id)).toEqual(['live']);
    expect(fs.existsSync(partial)).toBe(true);
    const old = (now - WINDOW_STALE_MS - 5000) / 1000;
    fs.utimesSync(partial, old, old);
    readOpenWindows(windowsDir, now);
    expect(fs.existsSync(partial)).toBe(false);
  });

  it('writes atomically and leaves no temp files behind', () => {
    const { windowsDir } = messengerPaths(home);
    const file = path.join(windowsDir, 'x.json');
    expect(writeFileAtomic(file, '{"a":1}')).toBe(true);
    expect(writeFileAtomic(file, '{"a":2}')).toBe(true);
    expect(fs.readFileSync(file, 'utf8')).toBe('{"a":2}');
    expect(fs.readdirSync(windowsDir).filter((n) => n.endsWith('.tmp'))).toEqual([]);
  });
});

describe('inbox replay', () => {
  it('does not deliver old prompts again after another window caps the file', () => {
    const { inboxDir } = messengerPaths(home);
    for (let i = 0; i < 20; i++) appendInboxEntry(inboxDir, 'e:/b', prompt(`old-${i}`));
    const got: string[] = [];
    const tailer = new InboxTailer(inboxDir, 'e:/b', (e) => got.push(e.id));
    tailer.start();
    for (let i = 0; i < 45; i++) appendInboxEntry(inboxDir, 'e:/b', prompt(`new-${i}`, 2));
    tailer.poll();
    const lines = fs.readFileSync(inboxFileFor(inboxDir, 'e:/b'), 'utf8').trim().split('\n');
    expect(lines.length).toBeLessThanOrEqual(60);
    expect(got.some((id) => id.startsWith('old-'))).toBe(false);
    const delivered = new Set(got);
    expect(delivered.size).toBe(got.length);
  });
});

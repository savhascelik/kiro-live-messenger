import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createLogger } from '../src/log';
import { FileStore } from '../src/store/fileStore';
import type { UserRecord } from '../src/store/types';

const lines: string[] = [];
const logger = createLogger('info', (l) => lines.push(l));
const dirs: string[] = [];
const tmp = () => (dirs[dirs.push(mkdtempSync(join(tmpdir(), 'klm-store-'))) - 1] as string);
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  lines.length = 0;
});

const rec = (handle: string, searchable = true): UserRecord => ({
  handle, publicKey: handle.padEnd(43, 'A'), createdAt: 1, searchable, allowNudges: false, contacts: [], requestsIn: [], blocked: [],
});

describe('FileStore', () => {
  it('persists and reloads records, looks up by key and searches by prefix', async () => {
    const dir = tmp();
    const s = new FileStore(dir, logger);
    s.create(rec('alice'));
    s.create(rec('alina', false));
    s.update('alice', (r) => void r.contacts.push('bobby'));
    await s.flush();
    const again = new FileStore(dir, logger);
    expect(again.byHandle('alice')?.contacts).toEqual(['bobby']);
    expect(again.byKey('alice'.padEnd(43, 'A'))?.handle).toBe('alice');
    expect(again.searchable('al', 10).map((r) => r.handle)).toEqual(['alice']);
    expect(readdirSync(dir)).toEqual(['users.json']);
  });
  it('never writes message-like fields', async () => {
    const dir = tmp();
    const s = new FileStore(dir, logger);
    s.create(rec('alice'));
    await s.flush();
    expect(Object.keys(JSON.parse(readFileSync(join(dir, 'users.json'), 'utf8')).users[0]).sort()).toEqual(
      ['allowNudges', 'blocked', 'contacts', 'createdAt', 'handle', 'publicKey', 'requestsIn', 'searchable'],
    );
  });
  it('moves a corrupt file aside and starts empty', () => {
    const dir = tmp();
    writeFileSync(join(dir, 'users.json'), '{ not json');
    const s = new FileStore(dir, logger);
    expect(s.byHandle('alice')).toBeUndefined();
    expect(readdirSync(dir).some((f) => f.startsWith('users.json.corrupt-'))).toBe(true);
    expect(lines.join('')).toContain('store_corrupt');
  });
});
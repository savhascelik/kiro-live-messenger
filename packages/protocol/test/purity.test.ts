import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '..', 'src');
const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]));

describe('protocol sources', () => {
  const all = files(root);
  it('find the source files', () => {
    expect(all.length).toBeGreaterThan(10);
  });
  it.each(['from \'node:', 'from \'vscode\'', 'document.', 'window.', 'require('])('never contain %s', (needle) => {
    for (const f of all) expect(readFileSync(f, 'utf8'), f).not.toContain(needle);
  });
  it('stay under 250 lines', () => {
    for (const f of all) expect(readFileSync(f, 'utf8').split('\n').length, f).toBeLessThan(250);
  });
});
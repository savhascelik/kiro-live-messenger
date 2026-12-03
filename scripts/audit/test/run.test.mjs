import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { runAudit } from '../audit.mjs';

const dir = realpathSync.native(mkdtempSync(join(tmpdir(), 'klm-audit-')));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const git = (...a) => execFileSync('git', a, { cwd: dir, stdio: 'ignore' });

describe('runAudit', () => {
  it('reports violations in a temp repo and skips dist', () => {
    git('init', '-q');
    mkdirSync(join(dir, 'packages/ui/src'), { recursive: true });
    mkdirSync(join(dir, 'dist'), { recursive: true });
    writeFileSync(join(dir, 'packages/ui/src/a.ts'), 'fetch(1)\n');
    writeFileSync(join(dir, 'dist/big.js'), 'x\n'.repeat(400));
    writeFileSync(join(dir, 'ok.ts'), 'export {};\n');
    const found = runAudit(dir);
    expect(found.map((v) => `${v.file}:${v.rule}`)).toEqual(['packages/ui/src/a.ts:webview-no-remote']);
  });

  it('detects a BOM', () => {
    writeFileSync(join(dir, 'bom.ts'), '\ufeffexport {};\n');
    expect(runAudit(dir).some((v) => v.rule === 'no-bom' && v.file === 'bom.ts')).toBe(true);
  });
});

describe('run-audits.mjs --hook', () => {
  it('prints nothing and exits 0', () => {
    const script = join(import.meta.dirname, '..', 'run-audits.mjs');
    const r = spawnSync(process.execPath, [script, '--hook'], { encoding: 'utf8' });
    expect(r.status).toBe(0);
    expect(r.stdout).toBe('');
    expect(r.stderr).toBe('');
  });
});
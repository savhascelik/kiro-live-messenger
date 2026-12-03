import { spawnSync } from 'node:child_process';
import { appendFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const reports = join(root, '.agents', 'reports');
const STEPS = [
  ['typecheck', ['run', 'typecheck']],
  ['test', ['test']],
];

function runStep(name, args) {
  const started = Date.now();
  const r = spawnSync('npm', args, {
    cwd: root,
    encoding: 'utf8',
    shell: process.platform === 'win32',
    windowsHide: true,
    maxBuffer: 64 * 1024 * 1024,
  });
  appendFileSync(join(reports, 'verify.log'), `\n=== ${name} (exit ${r.status}) ===\n${r.stdout ?? ''}${r.stderr ?? ''}`);
  return { name, exitCode: r.status ?? 1, ms: Date.now() - started };
}

mkdirSync(reports, { recursive: true });
try {
  writeFileSync(join(reports, 'verify.log'), `verify started ${new Date().toISOString()}\n`);
  const steps = STEPS.map(([name, args]) => runStep(name, args));
  writeFileSync(
    join(reports, 'verify.json'),
    JSON.stringify({ at: Date.now(), ok: steps.every((s) => s.exitCode === 0), steps }),
  );
} catch {
  // the lock is still removed below
} finally {
  rmSync(join(reports, 'verify.lock'), { force: true });
}
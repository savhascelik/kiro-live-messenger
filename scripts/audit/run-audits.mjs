import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnDetached } from '../hooks/spawn-detached.mjs';
import { readStdin } from '../hooks/read-stdin.mjs';
import { runAudit } from './audit.mjs';

const here = fileURLToPath(import.meta.url);
const root = resolve(dirname(here), '..', '..');
const hookMode = process.argv.includes('--hook');
const hookWorker = process.argv.includes('--hook-worker');

function writeReport() {
  const violations = runAudit(root);
  const dir = join(root, '.agents', 'reports');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'audit.json'), JSON.stringify({ at: Date.now(), ok: violations.length === 0, violations }, null, 2));
}

if (hookMode || hookWorker) {
  // Hook contract: print nothing, never throw, always exit 0, return quickly.
  // `--hook` hands the scan to a detached `--hook-worker` that writes the report file.
  (async () => {
    if (hookWorker) return writeReport();
    await readStdin(3000);
    spawnDetached(here, ['--hook-worker'], root);
  })()
    .catch(() => {})
    .finally(() => process.exit(0));
} else {
  const violations = runAudit(root);
  for (const v of violations) console.log(`${v.file}:${v.line} ${v.rule} ${v.message}`);
  if (violations.length > 0) {
    console.error(`audit failed: ${violations.length} violation(s)`);
    process.exit(1);
  }
  console.log('audit ok');
}
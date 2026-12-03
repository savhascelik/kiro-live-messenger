import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readStdin } from './read-stdin.mjs';
import { spawnDetached } from './spawn-detached.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const reports = join(root, '.agents', 'reports');
const LOCK_MAX_AGE_MS = 10 * 60 * 1000;

function newestMtime(dir, depth = 0) {
  let newest = 0;
  if (depth > 12 || !existsSync(dir)) return newest;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist') continue;
    const full = join(dir, entry.name);
    const m = entry.isDirectory() ? newestMtime(full, depth + 1) : statSync(full).mtimeMs;
    if (m > newest) newest = m;
  }
  return newest;
}

function sourcesChangedSince(at) {
  for (const group of ['packages', 'apps']) {
    const base = join(root, group);
    if (!existsSync(base)) continue;
    for (const pkg of readdirSync(base, { withFileTypes: true })) {
      if (!pkg.isDirectory()) continue;
      for (const sub of ['src', 'test']) {
        if (newestMtime(join(base, pkg.name, sub)) > at) return true;
      }
    }
  }
  return false;
}

function lastRunAt() {
  try {
    return Number(JSON.parse(readFileSync(join(reports, 'verify.json'), 'utf8')).at) || 0;
  } catch {
    return 0;
  }
}

function lockIsFresh(lock) {
  try {
    return Date.now() - statSync(lock).mtimeMs < LOCK_MAX_AGE_MS;
  } catch {
    return false;
  }
}

async function main() {
  await readStdin(3000); // payload content is not needed
  if (process.env.KLM_DEV_HOOKS_OFF === '1') return;
  const lock = join(reports, 'verify.lock');
  if (lockIsFresh(lock)) return;
  if (!sourcesChangedSince(lastRunAt())) return;
  mkdirSync(reports, { recursive: true });
  writeFileSync(lock, String(Date.now()));
  spawnDetached(join(root, 'scripts', 'hooks', 'verify-runner.mjs'), [], root);
}

// Hook contract: print nothing, always exit 0.
main()
  .catch(() => {})
  .finally(() => process.exit(0));
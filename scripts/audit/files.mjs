import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const SKIP_DIRS = ['dist/', 'node_modules/', '.worktrees/', '.agents/'];
const SKIP_FILES = ['package-lock.json'];
const BINARY = /\.(png|ico|vsix|woff2?|ttf)$/i;

export function shouldSkip(rel) {
  const p = `/${rel}`;
  if (SKIP_FILES.includes(rel.split('/').pop())) return true;
  if (BINARY.test(rel)) return true;
  return SKIP_DIRS.some((d) => p.includes(`/${d}`));
}

/** Lists tracked and untracked (not ignored) files as repo-relative POSIX paths. */
export function listFiles(root) {
  const out = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  return [...new Set(out.split('\n').map((l) => l.trim()).filter(Boolean))].filter((f) => !shouldSkip(f));
}

export function readText(root, rel) {
  return readFileSync(join(root, rel));
}
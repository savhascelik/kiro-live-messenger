import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export interface LocateEnv {
  platform: NodeJS.Platform;
  env: Record<string, string | undefined>;
  homeDir: string;
  /** Returns the real path of an existing regular file, or null. */
  realFile(file: string): string | null;
}

/**
 * Resolves through `fs.realpathSync.native`, so 8.3 short paths (`C:\Users\ABCDEF~1\...`) and
 * symlinks become the real long path before anything is spawned.
 */
export function realFile(file: string): string | null {
  try {
    const real = fs.realpathSync.native(file);
    return fs.statSync(real).isFile() ? real : null;
  } catch {
    return null;
  }
}

export const defaultLocateEnv = (): LocateEnv => ({ platform: process.platform, env: process.env, homeDir: os.homedir(), realFile });

/**
 * Candidate locations for the Kiro CLI binary: every PATH entry first, then the standard
 * per-user install folders. On Windows only `kiro-cli.exe` is accepted: `.cmd`/`.bat` shims
 * would need a shell, and the runner never spawns through a shell.
 */
export function kiroCliCandidates(e: LocateEnv): string[] {
  const win = e.platform === 'win32';
  const exe = win ? 'kiro-cli.exe' : 'kiro-cli';
  const pathVar = e.env['PATH'] ?? e.env['Path'] ?? '';
  const dirs = pathVar.split(win ? ';' : ':').map((d) => d.trim().replace(/^"(.*)"$/, '$1')).filter((d) => d !== '' && path.isAbsolute(d));
  const local = e.env['LOCALAPPDATA'] ?? path.join(e.homeDir, 'AppData', 'Local');
  const standard = win
    ? [
        path.join(local, 'Kiro-Cli'),
        path.join(local, 'Programs', 'Kiro-Cli'),
        path.join(local, 'Programs', 'kiro-cli'),
        path.join(e.homeDir, '.local', 'bin'),
        path.join(e.homeDir, '.kiro', 'bin'),
      ]
    : [path.join(e.homeDir, '.local', 'bin'), path.join(e.homeDir, '.kiro', 'bin'), '/usr/local/bin', '/opt/homebrew/bin'];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const dir of [...dirs, ...standard]) {
    const file = path.join(dir, exe);
    const key = win ? file.toLowerCase() : file;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(file);
  }
  return out;
}

/** First candidate that exists as a real file, resolved to its long real path. */
export function locateKiroCli(e: LocateEnv = defaultLocateEnv()): string | null {
  for (const file of kiroCliCandidates(e)) {
    const real = e.realFile(file);
    if (real) return real;
  }
  return null;
}

/**
 * `kiro-cli whoami --format json` prints top-level `accountType`, `provider` and `email` when
 * signed in (an older shape nests them under `account`). Anything else counts as signed out.
 * Only the presence of the fields is checked; the email is never read out or logged.
 */
export function isSignedIn(stdout: string): boolean {
  try {
    const v: unknown = JSON.parse(stdout.trim());
    if (typeof v !== 'object' || v === null) return false;
    const r = v as Record<string, unknown>;
    const acct = typeof r['account'] === 'object' && r['account'] !== null ? (r['account'] as Record<string, unknown>) : r;
    return typeof acct['accountType'] === 'string' || typeof acct['provider'] === 'string';
  } catch {
    return false;
  }
}

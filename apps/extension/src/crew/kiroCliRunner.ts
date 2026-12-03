import { spawn } from 'node:child_process';
import { isSignedIn, locateKiroCli } from './kiroCliLocate';

export type KiroCliFailure = 'unavailable' | 'signed_out' | 'timeout' | 'empty';
export type KiroCliResult = { ok: true; text: string } | { ok: false; reason: KiroCliFailure };
export type KiroCliRunner = (cwd: string, promptText: string, timeoutMs?: number) => Promise<KiroCliResult>;

type Spawned = { code: number | null; stdout: string; timedOut: boolean; error: boolean };
export type SpawnFn = (exe: string, args: string[], cwd: string, stdin: string | null, timeoutMs: number) => Promise<Spawned>;

const MAX_OUTPUT_BYTES = 16_384;
const MAX_REPLY_CHARS = 4000;
const WHOAMI_TIMEOUT_MS = 8000;
const SIGNED_IN_TTL_MS = 5 * 60_000;
const SIGNED_OUT_TTL_MS = 30_000;
// eslint-disable-next-line no-control-regex
const ANSI = /\x1b\[[0-9;?]*[a-zA-Z]/g;

export function cleanCliOutput(raw: string): string {
  return raw.replace(ANSI, '').replace(/\r\n/g, '\n').trim().slice(0, MAX_REPLY_CHARS);
}

/**
 * Runs one process without a shell, hidden, with stderr discarded (so a chatty child can never
 * fill an unread pipe and hang), stdout capped at 16 KB, and our own hook recorder switched off
 * through `KIRO_LIVE_MESSENGER_INTERNAL=1`.
 */
export const spawnCapped: SpawnFn = (exe, args, cwd, stdin, timeoutMs) =>
  new Promise((resolve) => {
    let bytes = 0;
    let stdout = '';
    let timedOut = false;
    let done = false;
    const finish = (r: Omit<Spawned, 'stdout' | 'timedOut'>): void => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve({ ...r, stdout, timedOut });
    };
    let child: ReturnType<typeof spawn>;
    try {
      child = spawn(exe, args, {
        cwd,
        shell: false,
        windowsHide: true,
        stdio: [stdin === null ? 'ignore' : 'pipe', 'pipe', 'ignore'],
        env: { ...process.env, KIRO_LIVE_MESSENGER_INTERNAL: '1', NO_COLOR: '1' },
      });
    } catch {
      return resolve({ code: null, stdout: '', timedOut: false, error: true });
    }
    const timer = setTimeout(() => {
      timedOut = true;
      try {
        child.kill();
      } catch {
        /* already gone */
      }
      finish({ code: null, error: false });
    }, timeoutMs);
    child.stdout?.on('data', (chunk: Buffer) => {
      if (bytes >= MAX_OUTPUT_BYTES) return;
      const part = chunk.subarray(0, MAX_OUTPUT_BYTES - bytes);
      bytes += part.length;
      stdout += part.toString('utf8');
    });
    child.on('error', () => finish({ code: null, error: true }));
    child.on('close', (code) => finish({ code, error: false }));
    if (stdin !== null) {
      child.stdin?.on('error', () => undefined);
      child.stdin?.end(stdin);
    }
  });

export interface CliRunnerDeps {
  locate(): string | null;
  spawn: SpawnFn;
  now(): number;
}

/**
 * Kiro CLI bridge: finds `kiro-cli` on PATH or in the standard per-user folders, confirms a
 * signed-in account with `whoami --format json` (which never starts a login), and only then
 * runs `chat --no-interactive --trust-tools=` (no tool may run) with the prompt on stdin.
 * `kiro-cli login` is never run.
 */
export function createKiroCliRunner(deps: CliRunnerDeps): KiroCliRunner {
  let auth: { exe: string; ok: boolean; until: number } | null = null;
  const signedIn = async (exe: string, cwd: string): Promise<boolean> => {
    if (auth && auth.exe === exe && deps.now() < auth.until) return auth.ok;
    const r = await deps.spawn(exe, ['whoami', '--format', 'json'], cwd, null, WHOAMI_TIMEOUT_MS);
    const ok = !r.error && !r.timedOut && r.code === 0 && isSignedIn(r.stdout);
    auth = { exe, ok, until: deps.now() + (ok ? SIGNED_IN_TTL_MS : SIGNED_OUT_TTL_MS) };
    return ok;
  };
  return async (cwd, promptText, timeoutMs = 30_000) => {
    const exe = deps.locate();
    if (!exe) return { ok: false, reason: 'unavailable' };
    if (!(await signedIn(exe, cwd))) return { ok: false, reason: 'signed_out' };
    const r = await deps.spawn(exe, ['chat', '--no-interactive', '--trust-tools='], cwd, promptText, timeoutMs);
    if (r.timedOut) return { ok: false, reason: 'timeout' };
    const text = cleanCliOutput(r.stdout);
    if (text.length > 0 && !r.error) return { ok: true, text };
    return { ok: false, reason: r.code === 0 ? 'empty' : 'unavailable' };
  };
}

export const kiroCliRunner: KiroCliRunner = createKiroCliRunner({ locate: () => locateKiroCli(), spawn: spawnCapped, now: Date.now });

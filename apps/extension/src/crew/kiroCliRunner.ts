import { spawn } from 'node:child_process';

export type KiroCliResult = { ok: true; text: string } | { ok: false; reason: 'unavailable' | 'timeout' | 'empty' };
export type KiroCliRunner = (cwd: string, promptText: string, timeoutMs?: number) => Promise<KiroCliResult>;

const MAX_OUTPUT_BYTES = 16_384;
const MAX_REPLY_CHARS = 4000;
// eslint-disable-next-line no-control-regex
const ANSI = /\x1b\[[0-9;?]*[a-zA-Z]/g;

export function cleanCliOutput(raw: string): string {
  return raw.replace(ANSI, '').replace(/\r\n/g, '\n').trim().slice(0, MAX_REPLY_CHARS);
}

/** Spawns `kiro-cli chat --no-interactive --trust-tools=` with `KIRO_LIVE_MESSENGER_INTERNAL=1`. */
export const kiroCliRunner: KiroCliRunner = (cwd, promptText, timeoutMs = 30_000) =>
  new Promise((resolve) => {
    let settled = false;
    let timedOut = false;
    let stdout = '';
    const finish = (res: KiroCliResult): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(res);
    };
    let child;
    try {
      child = spawn('kiro-cli', ['chat', '--no-interactive', '--trust-tools='], {
        cwd,
        shell: false,
        windowsHide: true,
        env: { ...process.env, KIRO_LIVE_MESSENGER_INTERNAL: '1' },
      });
    } catch {
      return resolve({ ok: false, reason: 'unavailable' });
    }
    const timer = setTimeout(() => {
      timedOut = true;
      try {
        child.kill();
      } catch {
        /* ignore */
      }
      finish({ ok: false, reason: 'timeout' });
    }, timeoutMs);

    child.stdout?.on('data', (chunk: Buffer | string) => {
      if (stdout.length < MAX_OUTPUT_BYTES) stdout += String(chunk);
    });
    child.on('error', () => finish({ ok: false, reason: 'unavailable' }));
    child.on('close', (code) => {
      if (timedOut) return finish({ ok: false, reason: 'timeout' });
      const cleaned = cleanCliOutput(stdout);
      if (cleaned.length > 0) return finish({ ok: true, text: cleaned });
      finish({ ok: false, reason: code === 0 ? 'empty' : 'unavailable' });
    });
    try {
      child.stdin?.write(promptText);
      child.stdin?.end();
    } catch {
      /* ignore broken pipe */
    }
  });

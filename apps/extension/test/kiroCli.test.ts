import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { isSignedIn, kiroCliCandidates, locateKiroCli, realFile } from '../src/crew/kiroCliLocate';
import { cleanCliOutput, createKiroCliRunner } from '../src/crew/kiroCliRunner';
import type { SpawnFn } from '../src/crew/kiroCliRunner';
import { KIRO_FOCUS_CHAT, VSCODE_CHAT_OPEN, openKiroChatInput } from '../src/crew/kiroChat';

const WIN = { platform: 'win32' as const, homeDir: 'C:\\Users\\me', realFile: () => null };

describe('locating kiro-cli', () => {
  it('checks PATH first, then the standard per-user folders, and only .exe on Windows', () => {
    const list = kiroCliCandidates({ ...WIN, env: { Path: 'C:\\tools;"C:\\quoted dir";relative', LOCALAPPDATA: 'C:\\Users\\me\\AppData\\Local' } });
    expect(list[0]).toBe(path.join('C:\\tools', 'kiro-cli.exe'));
    expect(list[1]).toBe(path.join('C:\\quoted dir', 'kiro-cli.exe'));
    expect(list).toContain(path.join('C:\\Users\\me\\AppData\\Local', 'Kiro-Cli', 'kiro-cli.exe'));
    expect(list).toContain(path.join('C:\\Users\\me', '.local', 'bin', 'kiro-cli.exe'));
    expect(list.every((f) => f.endsWith('kiro-cli.exe'))).toBe(true);
    expect(list.some((f) => f.startsWith('relative'))).toBe(false);
  });

  it('returns the first existing file through the real-path resolver', () => {
    const hit = path.join('C:\\Users\\me\\AppData\\Local', 'Kiro-Cli', 'kiro-cli.exe');
    const realFileFn = vi.fn((f: string) => (f === hit ? 'C:\\Users\\me\\AppData\\Local\\Kiro-Cli\\kiro-cli.exe' : null));
    expect(locateKiroCli({ ...WIN, env: { PATH: 'C:\\none' }, realFile: realFileFn })).toBe('C:\\Users\\me\\AppData\\Local\\Kiro-Cli\\kiro-cli.exe');
    expect(locateKiroCli({ ...WIN, env: {} })).toBeNull();
  });

  it('resolves short temp paths to the real long path and rejects folders', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'klm-'));
    const file = path.join(dir, 'kiro-cli.exe');
    fs.writeFileSync(file, '');
    expect(realFile(file)).toBe(fs.realpathSync.native(file));
    expect(realFile(dir)).toBeNull();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('reads the whoami shape without trusting anything else', () => {
    expect(isSignedIn('{"accountType":"Builder","provider":"Google","email":"x@y.z"}')).toBe(true);
    expect(isSignedIn('{"account":{"accountType":"Pro"}}')).toBe(true);
    expect(isSignedIn('{"error":"not logged in"}')).toBe(false);
    expect(isSignedIn('Please log in')).toBe(false);
  });
});

describe('kiro-cli runner', () => {
  const ok = (stdout: string) => ({ code: 0, stdout, timedOut: false, error: false });
  function make(results: Record<string, ReturnType<typeof ok>>, exe: string | null = 'C:\\k\\kiro-cli.exe') {
    let t = 0;
    const spawn = vi.fn<SpawnFn>(async (_exe, args) => results[args[0] ?? ''] ?? ok(''));
    const run = createKiroCliRunner({ locate: () => exe, spawn, now: () => t });
    return { run, spawn, advance: (ms: number) => void (t += ms) };
  }

  it('confirms the account with whoami, then runs chat without tools and caches the check', async () => {
    const m = make({ whoami: ok('{"accountType":"Builder"}'), chat: ok('\x1b[32mHello\x1b[0m\r\n') });
    expect(await m.run('E:\\repo', 'hi')).toEqual({ ok: true, text: 'Hello' });
    await m.run('E:\\repo', 'again');
    expect(m.spawn.mock.calls.map((c) => c[1])).toEqual([
      ['whoami', '--format', 'json'],
      ['chat', '--no-interactive', '--trust-tools='],
      ['chat', '--no-interactive', '--trust-tools='],
    ]);
    expect(m.spawn.mock.calls[1]?.[3]).toBe('hi');
    expect(m.spawn.mock.calls.flatMap((c) => c[1])).not.toContain('login');
  });

  it('never runs chat when signed out or not installed', async () => {
    const out = make({ whoami: ok('{"error":"signed out"}') });
    expect(await out.run('E:\\repo', 'hi')).toEqual({ ok: false, reason: 'signed_out' });
    expect(out.spawn).toHaveBeenCalledTimes(1);
    out.advance(31_000);
    await out.run('E:\\repo', 'hi');
    expect(out.spawn).toHaveBeenCalledTimes(2);
    expect(await make({}, null).run('E:\\repo', 'hi')).toEqual({ ok: false, reason: 'unavailable' });
  });

  it('reports timeouts and empty answers', async () => {
    const who = ok('{"provider":"Github"}');
    expect(await make({ whoami: who, chat: { ...ok(''), timedOut: true } }).run('E:\\r', 'x')).toEqual({ ok: false, reason: 'timeout' });
    expect(await make({ whoami: who, chat: ok('   ') }).run('E:\\r', 'x')).toEqual({ ok: false, reason: 'empty' });
    expect(cleanCliOutput('a'.repeat(5000))).toHaveLength(4000);
  });
});

describe('Send to Kiro Window', () => {
  const cmds = (ids: string[]) => ({ getCommands: vi.fn(async () => ids), executeCommand: vi.fn(async () => undefined) });

  it("prefers Kiro's own chat command and never submits", async () => {
    const c = cmds([VSCODE_CHAT_OPEN, KIRO_FOCUS_CHAT]);
    await openKiroChatInput(c, 'review this');
    expect(c.executeCommand).toHaveBeenCalledWith(KIRO_FOCUS_CHAT, { prompt: 'review this', clear: true, submit: false });
  });

  it('falls back to the generic chat command, then rejects so the caller copies to the clipboard', async () => {
    const generic = cmds([VSCODE_CHAT_OPEN]);
    await openKiroChatInput(generic, 'x');
    expect(generic.executeCommand).toHaveBeenCalledWith(VSCODE_CHAT_OPEN, { query: 'x', isPartialQuery: true });
    const none = cmds(['workbench.action.files.save']);
    await expect(openKiroChatInput(none, 'x')).rejects.toThrow();
    expect(none.executeCommand).not.toHaveBeenCalled();
  });
});

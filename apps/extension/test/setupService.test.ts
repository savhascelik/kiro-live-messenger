import fs from 'node:fs';
import os from 'node:os';
import { describe, expect, it, vi } from 'vitest';
import { messengerPaths } from '@kiro-live-messenger/crew-core';
import { SetupService } from '../src/setup/setupService';
import type { SetupDeps } from '../src/setup/setupService';
import { memento, silentLog, useTempHome } from './helpers';

const RECORDER = Buffer.from('// recorder v1\n');
const t = useTempHome();

function make(over: Partial<SetupDeps> = {}) {
  const notices: string[] = [];
  const state = memento();
  const deps: SetupDeps = {
    homeDir: os.homedir(), version: '1.0.0', isTrusted: () => true, readRecorder: async () => RECORDER,
    run: async () => 'v22.1.0\n', state, log: silentLog, publish: () => undefined,
    notice: (_l, code) => void notices.push(code), showInfo: vi.fn(async () => undefined),
    revealPanel: vi.fn(), onInstallChanged: vi.fn(), pollMs: 0, ...over,
  };
  return { svc: new SetupService(deps), deps, notices, state };
}

describe('SetupService', () => {
  it('writes nothing on init and reveals the panel once', async () => {
    const { svc, deps, state } = make();
    await svc.init();
    expect(fs.existsSync(messengerPaths(t.home()).hooksDir)).toBe(false);
    expect(deps.revealPanel).toHaveBeenCalledTimes(1);
    expect(state.data.get('klm.revealed')).toBe(true);
    await make({ state }).svc.init();
    expect(deps.revealPanel).toHaveBeenCalledTimes(1);
  });

  it('does not reveal in an untrusted workspace', async () => {
    const { svc, deps } = make({ isTrusted: () => false });
    await svc.init();
    expect(deps.revealPanel).not.toHaveBeenCalled();
  });

  it('installs into the temp home when trusted and Node 22 is present', async () => {
    const { svc, notices } = make();
    await svc.init();
    await svc.install();
    const p = messengerPaths(t.home());
    expect(fs.readFileSync(p.recorder).equals(RECORDER)).toBe(true);
    expect(fs.readFileSync(p.hookFile, 'utf8')).toContain('kiro-live-messenger');
    expect(svc.installStatus()).toBe('current');
    expect(notices).toEqual(['installed']);
  });

  it('never installs when untrusted', async () => {
    const { svc, notices } = make({ isTrusted: () => false });
    await svc.init();
    await svc.install();
    expect(notices).toEqual(['untrusted_workspace']);
    expect(fs.existsSync(messengerPaths(t.home()).hookFile)).toBe(false);
  });

  it.each([[null], ['v18.0.0\n']])('never installs when Node check gives %s', async (out) => {
    const { svc, notices } = make({ run: async () => out });
    await svc.init();
    await svc.install();
    expect(notices).toEqual(['node_missing']);
    expect(fs.existsSync(messengerPaths(t.home()).hookFile)).toBe(false);
  });

  it('removes exactly the hook and recorder and keeps the stream folder', async () => {
    const { svc, deps, notices } = make();
    await svc.init();
    await svc.install();
    const p = messengerPaths(t.home());
    fs.writeFileSync(`${p.streamDir}/sess_1.jsonl`, '{}\n');
    await svc.remove();
    expect(fs.existsSync(p.hookFile)).toBe(false);
    expect(fs.existsSync(p.recorder)).toBe(false);
    expect(fs.existsSync(`${p.streamDir}/sess_1.jsonl`)).toBe(true);
    expect(notices).toEqual(['installed', 'removed']);
    expect(deps.showInfo).toHaveBeenCalledWith(expect.stringContaining(p.streamDir));
  });

  it('offers the update once per version when the recorder is outdated', async () => {
    const first = make();
    await first.svc.init();
    await first.svc.install();
    const second = make({ readRecorder: async () => Buffer.from('// recorder v2\n'), state: first.state });
    await second.svc.init();
    expect(second.svc.installStatus()).toBe('outdated');
    expect(second.deps.showInfo).toHaveBeenCalledTimes(1);
    await make({ readRecorder: async () => Buffer.from('// recorder v2\n'), state: first.state }).svc.init();
  });

  it('detects hook install and removal from another window via periodic disk check without Reload Window', async () => {
    vi.useFakeTimers();
    try {
      const winA = make();
      const winB = make({ pollMs: 3000 });
      await winA.svc.init();
      await winB.svc.init();
      expect(winB.svc.installStatus()).toBe('missing');
      const callsBefore = (winB.deps.onInstallChanged as ReturnType<typeof vi.fn>).mock.calls.length;

      vi.advanceTimersByTime(3000);
      expect(winB.deps.onInstallChanged).toHaveBeenCalledTimes(callsBefore);

      await winA.svc.install();
      vi.advanceTimersByTime(3000);
      expect(winB.svc.installStatus()).toBe('current');
      expect(winB.deps.onInstallChanged).toHaveBeenLastCalledWith('current');

      await winA.svc.remove();
      vi.advanceTimersByTime(3000);
      expect(winB.svc.installStatus()).toBe('missing');
      expect(winB.deps.onInstallChanged).toHaveBeenLastCalledWith('missing');
      winB.svc.dispose();
    } finally {
      vi.useRealTimers();
    }
  });
});
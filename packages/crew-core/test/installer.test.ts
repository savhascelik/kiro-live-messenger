import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildHookConfig, hookCommand } from '../src/install/hookConfig';
import { getInstallStatus, installHook, planInstall, removeHook } from '../src/install/installer';
import { checkNode } from '../src/install/nodeCheck';
import { messengerPaths } from '../src/paths';
import { cleanup, tempHome } from './helpers';

let home: string;
beforeEach(() => {
  home = tempHome();
});
afterEach(() => cleanup(home));

const source = Buffer.from('// recorder v1\n');

describe('hook config', () => {
  it('writes six v1 entries with forward slash commands', () => {
    const cfg = JSON.parse(buildHookConfig('C:\\Users\\me\\.kiro\\kiro-live-messenger\\recorder.mjs'));
    expect(cfg.version).toBe('v1');
    expect(cfg.hooks.map((h: { trigger: string }) => h.trigger)).toEqual([
      'SessionStart',
      'UserPromptSubmit',
      'PostToolUse',
      'PostFileCreate',
      'PostFileSave',
      'Stop',
    ]);
    expect(cfg.hooks.every((h: { timeout: number }) => h.timeout === 15)).toBe(true);
    expect(cfg.hooks[2].action.command).toBe('node "C:/Users/me/.kiro/kiro-live-messenger/recorder.mjs" PostToolUse');
    expect(hookCommand('a\\b.mjs', 'Stop')).toBe('node "a/b.mjs" Stop');
  });
});

describe('installer', () => {
  it('plans exactly the paths it later writes', () => {
    const plan = planInstall(home);
    expect(fs.existsSync(plan.hookFile)).toBe(false);
    expect(fs.existsSync(path.dirname(plan.recorder))).toBe(false);
    const res = installHook({ homeDir: home, recorderSource: source });
    expect(res).toEqual({ ok: true, paths: plan });
    expect(fs.existsSync(plan.hookFile)).toBe(true);
    expect(fs.readFileSync(plan.recorder).equals(source)).toBe(true);
    expect(fs.statSync(plan.streamDir).isDirectory()).toBe(true);
    expect(fs.readdirSync(path.dirname(plan.hookFile))).toEqual(['kiro-live-messenger.json']);
  });

  it('reports missing, current, then outdated', () => {
    expect(getInstallStatus({ homeDir: home, recorderSource: source })).toBe('missing');
    installHook({ homeDir: home, recorderSource: source });
    expect(getInstallStatus({ homeDir: home, recorderSource: source })).toBe('current');
    expect(getInstallStatus({ homeDir: home, recorderSource: Buffer.from('// recorder v2\n') })).toBe('outdated');
    fs.writeFileSync(planInstall(home).hookFile, '{}');
    expect(getInstallStatus({ homeDir: home, recorderSource: source })).toBe('outdated');
  });

  it('removes the hook and recorder and keeps the stream folder', () => {
    installHook({ homeDir: home, recorderSource: source });
    const { streamDir, hookFile, recorder } = planInstall(home);
    fs.writeFileSync(path.join(streamDir, 's.jsonl'), 'x\n');
    const res = removeHook({ homeDir: home });
    expect(res).toEqual({ ok: true, removed: [hookFile, recorder], keptStreamDir: streamDir });
    expect(fs.existsSync(hookFile)).toBe(false);
    expect(fs.existsSync(recorder)).toBe(false);
    expect(fs.existsSync(path.join(streamDir, 's.jsonl'))).toBe(true);
    expect(removeHook({ homeDir: home })).toMatchObject({ ok: true, removed: [] });
  });

  it('returns write_failed instead of throwing', () => {
    const { appDir } = messengerPaths(home);
    fs.mkdirSync(path.dirname(appDir), { recursive: true });
    fs.writeFileSync(appDir, 'a file where a folder should be');
    const res = installHook({ homeDir: home, recorderSource: source });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe('write_failed');
  });
});

describe('checkNode', () => {
  it.each([
    ['v24.19.0\n', { ok: true, version: 'v24.19.0' }],
    ['v20.0.1', { ok: true, version: 'v20.0.1' }],
    ['v18.20.4', { ok: false, version: 'v18.20.4' }],
    ['garbage', { ok: false, version: null }],
    [null, { ok: false, version: null }],
  ])('output %j', async (out, expected) => {
    const calls: unknown[][] = [];
    const res = await checkNode(async (...args) => {
      calls.push(args);
      return out;
    });
    expect(res).toEqual(expected);
    expect(calls[0]).toEqual(['node', ['--version'], 5000]);
  });
  it('survives a throwing runner', async () => {
    expect(await checkNode(() => Promise.reject(new Error('spawn')))).toEqual({ ok: false, version: null });
  });
});

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '..', '..', '..');
const payload = JSON.stringify({ session_id: 'sess_test', hook_event_name: 'Stop', cwd: root });
const hookFiles = ['project-audit.json', 'verify-on-stop.json'];
const readHook = (file) => JSON.parse(readFileSync(join(root, '.kiro', 'hooks', file), 'utf8'));

describe('project hook files', () => {
  it.each(hookFiles)('%s follows the v1 contract', (file) => {
    const json = readHook(file);
    expect(json.version).toBe('v1');
    for (const h of json.hooks) {
      expect(h.trigger).toBe('Stop');
      expect(h.timeout).toBe(15);
      expect(h.action.type).toBe('command');
    }
  });

  it.each(hookFiles)('%s runs silently, exits 0 and stays fast', (file) => {
    const [cmd, ...args] = readHook(file).hooks[0].action.command.split(' ');
    expect(cmd).toBe('node');
    const started = Date.now();
    const r = spawnSync(process.execPath, args, {
      cwd: root,
      input: payload,
      encoding: 'utf8',
      env: { ...process.env, KLM_DEV_HOOKS_OFF: '1' },
    });
    expect(r.status).toBe(0);
    expect(r.stdout).toBe('');
    expect(r.stderr).toBe('');
    expect(Date.now() - started).toBeLessThan(1500);
  });

  it('exits 0 with garbage on stdin', () => {
    const r = spawnSync(process.execPath, ['scripts/hooks/verify-on-stop.mjs'], {
      cwd: root,
      input: '\u0000{not json',
      encoding: 'utf8',
      env: { ...process.env, KLM_DEV_HOOKS_OFF: '1' },
    });
    expect(r.status).toBe(0);
    expect(r.stdout + r.stderr).toBe('');
  });

  it('the audit worker writes a report', () => {
    const r = spawnSync(process.execPath, ['scripts/audit/run-audits.mjs', '--hook-worker'], { cwd: root, encoding: 'utf8' });
    expect(r.status).toBe(0);
    expect(r.stdout + r.stderr).toBe('');
    expect(existsSync(join(root, '.agents', 'reports', 'audit.json'))).toBe(true);
  });
});
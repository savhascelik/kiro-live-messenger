import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { appendRecord, buildRecord } from '../src/recorder/record';
import { cleanup, tempHome } from './helpers';

let home: string;
beforeEach(() => {
  home = tempHome();
  vi.spyOn(os, 'homedir').mockReturnValue(home);
});
afterEach(() => {
  vi.restoreAllMocks();
  cleanup(home);
});

const env = {};

describe('buildRecord', () => {
  it('stores no prompt for workflow prompts', () => {
    const r = buildRecord('UserPromptSubmit', { session_id: 's1', cwd: 'e:\\r', prompt: '<workflow_prompt>do X wf_abcd1234' }, 5, env);
    expect(r).toMatchObject({ promptKind: 'workflow', prompt: null, workflowId: 'wf_abcd1234', sessionId: 's1' });
  });
  it('redacts user prompts', () => {
    const r = buildRecord('UserPromptSubmit', { session_id: 's1', prompt: 'fix the login bug sk-aaaaaaaaaaaaaaaaaaaaaaaa' }, 5, env);
    expect(r).toMatchObject({ promptKind: 'user', prompt: 'fix the login bug [redacted]', cwd: null });
  });
  it('returns null for a prompt that is not a string', () => {
    expect(buildRecord('UserPromptSubmit', { session_id: 's1' }, 5, env)).toBeNull();
  });
  it('never stores tool input or response', () => {
    const payload = { session_id: 's', tool_name: 'execute_pwsh', tool_input: { command: 'npm test SECRET' }, tool_response: 'x\nExit Code: 1' };
    const r = buildRecord('PostToolUse', payload, 5, env);
    expect(r).toMatchObject({ toolName: 'execute_pwsh', test: 'fail' });
    expect(JSON.stringify(r)).not.toContain('SECRET');
  });
  it('omits test for ordinary tools and defaults the tool name', () => {
    const r = buildRecord('PostToolUse', { session_id: 's' }, 5, env);
    expect(r).toEqual({ v: 1, at: 5, trigger: 'PostToolUse', sessionId: 's', cwd: null, toolName: 'unknown' });
  });
  it('keeps only the basename of file paths', () => {
    const win = buildRecord('PostFileSave', { session_id: 's', file_path: 'C:\\Users\\me\\proj\\a.ts' }, 5, env);
    const posix = buildRecord('PostFileCreate', { session_id: 's', file_path: '/home/me/b.ts' }, 5, env);
    expect(win).toMatchObject({ filePath: 'a.ts' });
    expect(posix).toMatchObject({ filePath: 'b.ts' });
    expect(buildRecord('PostFileSave', { session_id: 's' }, 5, env)).toBeNull();
  });
  it('falls back to KIRO_SESSION_ID then unknown', () => {
    expect(buildRecord('Stop', {}, 5, { KIRO_SESSION_ID: 'sess_env' })).toMatchObject({ sessionId: 'sess_env' });
    expect(buildRecord('SessionStart', {}, 5, {})).toMatchObject({ sessionId: 'unknown' });
  });
});

describe('appendRecord', () => {
  it('appends one line per record under the temp home only', () => {
    const r = buildRecord('Stop', { session_id: 'sess_a/b', cwd: 'e:\\r' }, 5, env)!;
    appendRecord(os.homedir(), r);
    appendRecord(os.homedir(), r);
    const dir = path.join(home, '.kiro', 'kiro-live-messenger', 'stream');
    const files = fs.readdirSync(dir);
    expect(files).toEqual(['sess_a_b.jsonl']);
    const lines = fs.readFileSync(path.join(dir, files[0]!), 'utf8').trim().split('\n');
    expect(lines).toHaveLength(2);
    expect(JSON.parse(lines[0]!)).toMatchObject({ trigger: 'Stop', sessionId: 'sess_a/b' });
  });
});

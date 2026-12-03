import { describe, expect, it } from 'vitest';
import { parseStreamLine, safeSessionFileName } from '../src';

const base = { v: 1, at: 1700000000000, sessionId: 'sess_1', cwd: 'e:\\repo' };
const line = (o: object) => JSON.stringify({ ...base, ...o });

describe('parseStreamLine', () => {
  it.each([
    [{ trigger: 'SessionStart' }],
    [{ trigger: 'Stop' }],
    [{ trigger: 'PostToolUse', toolName: 'fs_write', test: 'fail' }],
    [{ trigger: 'PostToolUse', toolName: 'read_file', extra: 1 }],
    [{ trigger: 'PostFileSave', filePath: 'a.ts' }],
    [{ trigger: 'PostFileCreate', filePath: 'b.ts' }],
    [{ trigger: 'UserPromptSubmit', prompt: 'hi', promptKind: 'workflow', workflowId: 'wf_abcd1234' }],
    [{ trigger: 'SessionStart', cwd: null }],
  ])('accepts %j', (o) => {
    expect(parseStreamLine(line(o))?.trigger).toBe(o.trigger);
  });

  it('defaults promptKind to user and keeps workflowId only when valid', () => {
    const r = parseStreamLine(line({ trigger: 'UserPromptSubmit', prompt: null, workflowId: 'bad' }));
    expect(r).toMatchObject({ promptKind: 'user', prompt: null });
    expect(r && 'workflowId' in r).toBe(false);
  });

  it.each([
    ['not json'],
    ['[]'],
    ['null'],
    [line({ trigger: 'Nope' })],
    [line({ trigger: 'Stop', v: 2 })],
    [line({ trigger: 'Stop', at: 0 })],
    [line({ trigger: 'Stop', sessionId: '' })],
    [line({ trigger: 'Stop', cwd: 5 })],
    [line({ trigger: 'PostToolUse' })],
    [line({ trigger: 'PostToolUse', toolName: 'x', test: 'maybe' })],
    [line({ trigger: 'PostFileSave' })],
    [line({ trigger: 'UserPromptSubmit', promptKind: 'robot' })],
    [line({ trigger: 'UserPromptSubmit', prompt: 'x'.repeat(2001) })],
  ])('rejects %s', (l) => {
    expect(parseStreamLine(l)).toBeNull();
  });
});

describe('safeSessionFileName', () => {
  it.each([
    ['sess_abc-1', 'sess_abc-1'],
    ['a/b\\c:d', 'a_b_c_d'],
    ['', 'unknown'],
    ['x'.repeat(200), 'x'.repeat(80)],
  ])('%s', (input, out) => {
    expect(safeSessionFileName(input)).toBe(out);
  });
});
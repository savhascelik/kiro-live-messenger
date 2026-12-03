import { describe, expect, it } from 'vitest';
import { detectTest } from '../src/recorder/testDetect';

describe('detectTest', () => {
  it('passes on exit code 0', () => {
    expect(detectTest({ command: 'npm test' }, 'ok\nExit Code: 0')).toBe('pass');
  });
  it('fails on non-zero exit code', () => {
    expect(detectTest({ command: 'npx vitest run' }, 'bad\nExit Code: 1')).toBe('fail');
    expect(detectTest({ cmd: 'pytest -q' }, { output: 'x\nExit Code: -1\n' })).toBe('fail');
  });
  it('ignores non-test commands and missing exit codes', () => {
    expect(detectTest({ command: 'ls' }, 'Exit Code: 1')).toBeUndefined();
    expect(detectTest({ command: 'npm test' }, 'no code here')).toBeUndefined();
    expect(detectTest(null, 'Exit Code: 1')).toBeUndefined();
    expect(detectTest({ command: 'npm test' }, 42)).toBeUndefined();
  });
});

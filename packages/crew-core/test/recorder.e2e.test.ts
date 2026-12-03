import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cleanup, tempHome } from './helpers';

let outDir: string;
let recorder: string;
const homes: string[] = [];

beforeAll(async () => {
  outDir = tempHome();
  recorder = path.join(outDir, 'recorder.mjs');
  await build({
    entryPoints: [path.join(import.meta.dirname, '..', 'src', 'recorder', 'main.ts')],
    outfile: recorder,
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node20',
    logLevel: 'silent',
  });
});
afterAll(() => {
  cleanup(outDir);
  homes.forEach(cleanup);
});

function run(args: string[], input: string, extraEnv: Record<string, string> = {}) {
  const home = tempHome();
  homes.push(home);
  const started = Date.now();
  const res = spawnSync(process.execPath, [recorder, ...args], {
    input,
    encoding: 'utf8',
    env: { ...process.env, HOME: home, USERPROFILE: home, ...extraEnv },
  });
  const dir = path.join(home, '.kiro', 'kiro-live-messenger', 'stream');
  const files = fs.existsSync(dir) ? fs.readdirSync(dir) : [];
  const lines = files.flatMap((f) => fs.readFileSync(path.join(dir, f), 'utf8').split('\n').filter(Boolean));
  return { res, lines, ms: Date.now() - started };
}

const payload = JSON.stringify({ session_id: 'sess_e2e', cwd: 'e:\\r', tool_name: 'fs_write', tool_input: { x: 'SECRET' } });

describe('recorder bundle', () => {
  it('appends one line, prints nothing, exits 0', () => {
    const { res, lines, ms } = run(['PostToolUse'], payload);
    expect(res.status).toBe(0);
    expect(res.stdout).toBe('');
    expect(res.stderr).toBe('');
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0]!)).toMatchObject({ trigger: 'PostToolUse', toolName: 'fs_write', sessionId: 'sess_e2e' });
    expect(lines[0]).not.toContain('SECRET');
    expect(ms).toBeLessThan(1500);
  });
  it('records a failing test', () => {
    const body = JSON.stringify({ session_id: 's', tool_name: 'execute_pwsh', tool_input: { command: 'npm test' }, tool_response: 'x\nExit Code: 1' });
    expect(JSON.parse(run(['PostToolUse'], body).lines[0]!)).toMatchObject({ test: 'fail' });
  });
  it.each([
    ['garbage stdin', ['PostToolUse'], 'not json {', {}],
    ['empty stdin', ['PostToolUse'], '', {}],
    ['array stdin', ['PostToolUse'], '[1]', {}],
    ['no trigger', [], payload, {}],
    ['unknown trigger', ['PreToolUse'], payload, {}],
    ['recorder off', ['PostToolUse'], payload, { KIRO_LIVE_MESSENGER_RECORDER_OFF: '1' }],
    ['internal cli call', ['PostToolUse'], payload, { KIRO_LIVE_MESSENGER_INTERNAL: '1' }],
  ] as const)('%s writes nothing and exits 0', (_name, args, input, env) => {
    const { res, lines } = run([...args], input, { ...env });
    expect(res.status).toBe(0);
    expect(res.stdout).toBe('');
    expect(res.stderr).toBe('');
    expect(lines).toHaveLength(0);
  });
});

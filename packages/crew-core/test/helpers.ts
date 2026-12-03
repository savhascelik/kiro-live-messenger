import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { StreamRecord } from '@kiro-live-messenger/protocol';

export function tempHome(): string {
  return fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'klm-')));
}

export function cleanup(dir: string): void {
  fs.rmSync(dir, { recursive: true, force: true });
}

const base = (at: number, sessionId: string, cwd: string | null) => ({ v: 1 as const, at, sessionId, cwd });
const CWD = 'e:\\repo\\alpha';

export const rec = {
  start: (at: number, sid: string, cwd: string | null = CWD): StreamRecord => ({
    ...base(at, sid, cwd),
    trigger: 'SessionStart',
  }),
  prompt: (
    at: number,
    sid: string,
    promptKind: 'user' | 'workflow' | 'orchestrator' = 'user',
    cwd: string | null = CWD,
    workflowId?: string,
  ): StreamRecord => ({
    ...base(at, sid, cwd),
    trigger: 'UserPromptSubmit',
    promptKind,
    prompt: null,
    ...(workflowId ? { workflowId } : {}),
  }),
  tool: (at: number, sid: string, toolName: string, test?: 'pass' | 'fail', cwd: string | null = CWD): StreamRecord => ({
    ...base(at, sid, cwd),
    trigger: 'PostToolUse',
    toolName,
    ...(test ? { test } : {}),
  }),
  file: (at: number, sid: string, filePath: string, cwd: string | null = CWD): StreamRecord => ({
    ...base(at, sid, cwd),
    trigger: 'PostFileSave',
    filePath,
  }),
  stop: (at: number, sid: string, cwd: string | null = CWD): StreamRecord => ({
    ...base(at, sid, cwd),
    trigger: 'Stop',
  }),
};

export const line = (r: StreamRecord): string => JSON.stringify(r) + '\n';

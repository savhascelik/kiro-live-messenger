import { STREAM_VERSION } from './limits';
import { isObject, isOneOf, isStr } from './guards/kit';

export type HookTrigger =
  | 'SessionStart'
  | 'UserPromptSubmit'
  | 'PostToolUse'
  | 'PostFileCreate'
  | 'PostFileSave'
  | 'Stop';
export const HOOK_TRIGGERS: readonly HookTrigger[] = [
  'SessionStart',
  'UserPromptSubmit',
  'PostToolUse',
  'PostFileCreate',
  'PostFileSave',
  'Stop',
];
export type PromptKind = 'user' | 'workflow' | 'orchestrator';
const PROMPT_KINDS: readonly PromptKind[] = ['user', 'workflow', 'orchestrator'];

interface RecordBase {
  v: 1;
  at: number;
  sessionId: string;
  cwd: string | null;
}
export interface SessionStartRecord extends RecordBase {
  trigger: 'SessionStart';
}
export interface PromptRecord extends RecordBase {
  trigger: 'UserPromptSubmit';
  promptKind: PromptKind;
  prompt: string | null; // redacted, <= 500 code points, only for promptKind 'user'
  promptRedactionFailed?: true;
  workflowId?: string; // /^wf_[A-Za-z0-9]{4,40}$/
}
export interface ToolRecord extends RecordBase {
  trigger: 'PostToolUse';
  toolName: string;
  test?: 'pass' | 'fail';
}
export interface FileRecord extends RecordBase {
  trigger: 'PostFileCreate' | 'PostFileSave';
  filePath: string; // basename only
}
export interface StopRecord extends RecordBase {
  trigger: 'Stop';
}
export type StreamRecord = SessionStartRecord | PromptRecord | ToolRecord | FileRecord | StopRecord;

const WORKFLOW_ID = /^wf_[A-Za-z0-9]{4,40}$/;

export function parseStreamLine(line: string): StreamRecord | null {
  try {
    const raw: unknown = JSON.parse(line);
    if (!isObject(raw) || raw['v'] !== STREAM_VERSION) return null;
    const { at, trigger, sessionId, cwd } = raw;
    if (typeof at !== 'number' || !Number.isFinite(at) || at <= 0) return null;
    if (!isOneOf(trigger, HOOK_TRIGGERS) || !isStr(sessionId, 1, 200)) return null;
    if (cwd !== null && !isStr(cwd, 0, 1000)) return null;
    const base = { v: 1 as const, at, sessionId, cwd: cwd as string | null };
    switch (trigger) {
      case 'SessionStart':
        return { ...base, trigger };
      case 'Stop':
        return { ...base, trigger };
      case 'PostToolUse': {
        if (!isStr(raw['toolName'], 1, 200)) return null;
        const test = raw['test'];
        if (test !== undefined && test !== 'pass' && test !== 'fail') return null;
        return test ? { ...base, trigger, toolName: raw['toolName'], test } : { ...base, trigger, toolName: raw['toolName'] };
      }
      case 'PostFileCreate':
      case 'PostFileSave':
        return isStr(raw['filePath'], 1, 260) ? { ...base, trigger, filePath: raw['filePath'] } : null;
      case 'UserPromptSubmit':
        return parsePrompt(raw, base);
    }
  } catch {
    return null;
  }
}

function parsePrompt(raw: Record<string, unknown>, base: RecordBase): PromptRecord | null {
  const kind = raw['promptKind'] ?? 'user';
  if (!isOneOf(kind, PROMPT_KINDS)) return null;
  const prompt = raw['prompt'] ?? null;
  if (prompt !== null && !isStr(prompt, 0, 2000)) return null;
  const rec: PromptRecord = { ...base, trigger: 'UserPromptSubmit', promptKind: kind, prompt };
  if (raw['promptRedactionFailed'] === true) rec.promptRedactionFailed = true;
  const wf = raw['workflowId'];
  if (typeof wf === 'string' && WORKFLOW_ID.test(wf)) rec.workflowId = wf;
  return rec;
}

export function safeSessionFileName(sessionId: string): string {
  const cleaned = String(sessionId).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 80);
  return cleaned === '' ? 'unknown' : cleaned;
}
import fs from 'node:fs';
import path from 'node:path';
import { redactForStream, safeSessionFileName, STREAM_VERSION } from '@kiro-live-messenger/protocol';
import type { HookTrigger, StreamRecord } from '@kiro-live-messenger/protocol';
import { classifyPrompt, extractWorkflowId } from '../classify';
import { messengerPaths } from '../paths';
import { detectTest } from './testDetect';

export interface RecorderEnv {
  KIRO_SESSION_ID?: string | undefined;
}

type Payload = Record<string, unknown>;

function str(value: unknown, max: number): string | null {
  return typeof value === 'string' && value !== '' ? value.slice(0, max) : null;
}

function baseName(filePath: string): string {
  const parts = filePath.split(/[\\/]/).filter((p) => p !== '');
  return parts[parts.length - 1] ?? '';
}

export function buildRecord(trigger: HookTrigger, payload: Payload, at: number, env: RecorderEnv): StreamRecord | null {
  const sessionId = str(payload['session_id'], 200) ?? str(env.KIRO_SESSION_ID, 200) ?? 'unknown';
  const base = { v: STREAM_VERSION, at, sessionId, cwd: str(payload['cwd'], 1000) } as const;
  switch (trigger) {
    case 'SessionStart':
    case 'Stop':
      return { ...base, trigger };
    case 'UserPromptSubmit': {
      const prompt = payload['prompt'];
      if (typeof prompt !== 'string') return null;
      const promptKind = classifyPrompt(prompt);
      const workflowId = extractWorkflowId(prompt);
      const record: StreamRecord = { ...base, trigger, promptKind, prompt: null };
      if (promptKind === 'user') {
        const redacted = redactForStream(prompt);
        record.prompt = redacted.text;
        if (redacted.failed) record.promptRedactionFailed = true;
      }
      if (workflowId) record.workflowId = workflowId;
      return record;
    }
    case 'PostToolUse': {
      const toolName = str(payload['tool_name'], 200) ?? 'unknown';
      const test = detectTest(payload['tool_input'], payload['tool_response']);
      return test ? { ...base, trigger, toolName, test } : { ...base, trigger, toolName };
    }
    case 'PostFileCreate':
    case 'PostFileSave': {
      const file = str(payload['file_path'], 1000);
      const name = file === null ? '' : baseName(file).slice(0, 260);
      return name === '' ? null : { ...base, trigger, filePath: name };
    }
  }
}

export function appendRecord(homeDir: string, record: StreamRecord): void {
  const { streamDir } = messengerPaths(homeDir);
  fs.mkdirSync(streamDir, { recursive: true });
  const file = path.join(streamDir, `${safeSessionFileName(record.sessionId)}.jsonl`);
  fs.appendFileSync(file, JSON.stringify(record) + '\n', 'utf8');
}

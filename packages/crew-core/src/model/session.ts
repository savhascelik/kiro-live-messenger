import type { PromptKind, StreamRecord, ToolCategory } from '@kiro-live-messenger/protocol';
import { categorizeTool } from '../tools';
import { newStats, recordFile, recordTool } from './summary';
import type { RunStats } from './summary';

export type SessionKind = 'pending' | 'window' | 'subagent';

export interface SessionState {
  id: string;
  kind: SessionKind;
  cwd: string | null;
  cwdKey: string;
  workflowId: string | null;
  firstSeenAt: number;
  lastEventAt: number;
  running: boolean;
  runStartedAt: number;
  lastPromptAt: number;
  lastToolAt: number;
  lastTool: string | null;
  lastCategory: ToolCategory | null;
  lastTest: 'pass' | 'fail' | undefined;
  lastFile: string | null;
  stats: RunStats;
  /** Totals of the last finished run, used for the idle personal message. */
  doneTotals: { tools: number; files: number } | null;
}

export interface RunEnd {
  startedAt: number;
  endedAt: number;
  stats: RunStats;
}

export interface SessionEffect {
  prompt?: PromptKind;
  nudge?: true;
  ended?: RunEnd;
}

export function cwdKeyOf(cwd: string | null): string {
  if (cwd === null || cwd.trim() === '') return 'unknown';
  const key = cwd.trim().replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
  return key === '' ? '/' : key.slice(0, 280);
}

/** True when `sessionKey` is inside `selfKey` (including `.worktrees/...` and subdirectories). */
export function matchesWorkspace(sessionKey: string, selfKey: string): boolean {
  if (selfKey === '' || selfKey === 'unknown' || sessionKey === '' || sessionKey === 'unknown') return false;
  if (sessionKey === selfKey) return true;
  const prefix = selfKey === '/' ? '/' : `${selfKey}/`;
  return sessionKey.startsWith(prefix);
}

export function newSession(id: string, at: number): SessionState {
  return {
    id,
    kind: 'pending',
    cwd: null,
    cwdKey: 'unknown',
    workflowId: null,
    firstSeenAt: at,
    lastEventAt: at,
    running: false,
    runStartedAt: at,
    lastPromptAt: 0,
    lastToolAt: 0,
    lastTool: null,
    lastCategory: null,
    lastTest: undefined,
    lastFile: null,
    stats: newStats(),
    doneTotals: null,
  };
}

function startRun(s: SessionState, at: number): void {
  s.running = true;
  s.runStartedAt = at;
  s.stats = newStats();
  s.lastTool = null;
  s.lastCategory = null;
  s.lastTest = undefined;
  s.lastFile = null;
  s.lastToolAt = 0;
  s.doneTotals = null;
}

export function applyToSession(s: SessionState, rec: StreamRecord): SessionEffect {
  const effect: SessionEffect = {};
  s.lastEventAt = Math.max(s.lastEventAt, rec.at);
  if (rec.cwd !== null) {
    s.cwd = rec.cwd;
    s.cwdKey = cwdKeyOf(rec.cwd);
  }
  switch (rec.trigger) {
    case 'UserPromptSubmit': {
      if (s.kind === 'pending') s.kind = rec.promptKind === 'workflow' ? 'subagent' : 'window';
      if (rec.workflowId) s.workflowId = rec.workflowId;
      startRun(s, rec.at);
      s.stats.sawPrompt = true;
      s.lastPromptAt = rec.at;
      effect.prompt = rec.promptKind;
      break;
    }
    case 'PostToolUse': {
      if (!s.running) startRun(s, rec.at);
      const category = categorizeTool(rec.toolName);
      s.lastTool = rec.toolName;
      s.lastCategory = category;
      s.lastTest = rec.test;
      s.lastToolAt = rec.at;
      recordTool(s.stats, category, rec.test);
      if (rec.test === 'fail') effect.nudge = true;
      break;
    }
    case 'PostFileCreate':
    case 'PostFileSave':
      if (s.running) {
        recordFile(s.stats, rec.filePath);
        s.lastFile = rec.filePath;
      }
      break;
    case 'Stop':
      if (s.running) {
        s.running = false;
        if (s.stats.sawPrompt || s.stats.toolTotal > 0) {
          effect.ended = { startedAt: s.runStartedAt, endedAt: rec.at, stats: s.stats };
          s.doneTotals = { tools: s.stats.toolTotal, files: s.stats.files.size + s.stats.fileOverflow };
        }
      }
      break;
    case 'SessionStart':
      break;
  }
  return effect;
}

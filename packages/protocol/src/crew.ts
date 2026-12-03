export type ToolCategory = 'write' | 'read' | 'shell' | 'web' | 'workflow' | 'other';
export const TOOL_CATEGORIES: readonly ToolCategory[] = ['write', 'read', 'shell', 'web', 'workflow', 'other'];
export type BuddyStatus = 'online' | 'busy' | 'away' | 'offline';
export type BuddyKind = 'window' | 'subagent';

export interface CrewBuddyView {
  id: string; // 'window:<lowercased cwd>' or 'session:<sessionId>', <= 300 chars
  kind: BuddyKind;
  displayName: string; // <= 80
  status: BuddyStatus;
  personalMessage: string; // <= 120
  typing: boolean;
  running: boolean;
  isSelf: boolean;
  workflowId: string | null;
  avatarSeed: string;
  lastEventAt: number;
}

export interface SummaryCard {
  buddyId: string;
  displayName: string;
  startedAt: number;
  endedAt: number;
  toolCounts: Record<ToolCategory, number>;
  toolTotal: number;
  files: string[]; // basenames, <= 8 entries
  moreFiles: number;
  tests: { pass: number; fail: number };
}

export interface CrewActivity {
  anyRunning: boolean;
  windowRunning: boolean;
  runningCount: number;
}

export type CrewUiEvent =
  | { kind: 'signedIn'; buddyId: string; displayName: string }
  | { kind: 'taskStarted'; buddyId: string; displayName: string }
  | { kind: 'workflowActivity'; buddyId: string; displayName: string; label: string } // label <= 80
  | { kind: 'nudge'; buddyId: string; displayName: string; reason: 'testFailed' }
  | { kind: 'summary'; summary: SummaryCard }
  | { kind: 'allFinished'; at: number };
import type { BuddyStatus, CrewBuddyView } from '@kiro-live-messenger/protocol';
import { personalMessageFor } from '../tools';
import type { OpenWindowEntry } from '../windows/registry';
import { cwdKeyOf } from './session';
import type { SessionState } from './session';

export interface SelfInfo {
  cwdKey: string;
  name: string;
}

const MIN = 60_000;
const MAX_BUDDIES = 50;
const TYPING_TOOL_MS = 8000;
const TYPING_PROMPT_MS = 3000;

export function selfInfo(selfCwd: string | null, selfName: string): SelfInfo {
  return { cwdKey: cwdKeyOf(selfCwd), name: selfName };
}

export function buddyIdFor(s: SessionState): string {
  return s.kind === 'subagent' ? `session:${s.id}` : `window:${s.cwdKey}`;
}

function baseNameOf(cwd: string | null): string {
  const parts = (cwd ?? '').split(/[\\/]/).filter((p) => p !== '');
  return parts[parts.length - 1] ?? 'workspace';
}

export function buddyNameFor(s: SessionState, self: SelfInfo): string {
  if (s.kind === 'subagent') {
    const sid = s.id.slice(0, 13);
    return s.workflowId ? `Crew ${s.workflowId.slice(0, 10)} · ${sid}` : `Crew ${sid}`;
  }
  return s.cwdKey === self.cwdKey ? `Kiro @ ${self.name}` : `Kiro @ ${baseNameOf(s.cwd)}`.slice(0, 80);
}

function idleMessage(s: SessionState): string {
  if (s.kind === 'subagent') return 'Step finished';
  return s.doneTotals ? `Done · ${s.doneTotals.tools} tools, ${s.doneTotals.files} files` : 'Waiting for your next prompt';
}

function messageFor(s: SessionState): string {
  if (!s.running) return idleMessage(s);
  if (s.lastTool === null || s.lastCategory === null) {
    return s.kind === 'subagent' ? 'Reading the workflow brief…' : 'Thinking…';
  }
  return personalMessageFor({ category: s.lastCategory, toolName: s.lastTool, test: s.lastTest, lastFile: s.lastFile });
}

function windowStatus(running: boolean, idleMs: number, isSelf: boolean, isOpen: boolean): BuddyStatus {
  if (running || isOpen || idleMs < 5 * MIN) return 'online';
  if (idleMs < 30 * MIN || isSelf) return 'away';
  return 'offline';
}

function build(group: SessionState[], now: number, self: SelfInfo, openKeys: ReadonlySet<string>): CrewBuddyView {
  const sorted = [...group].sort((a, b) => b.lastEventAt - a.lastEventAt);
  const lead = sorted.find((s) => s.running) ?? sorted[0]!;
  const running = group.some((s) => s.running);
  const lastEventAt = sorted[0]!.lastEventAt;
  const id = buddyIdFor(lead);
  const isSelf = lead.kind !== 'subagent' && lead.cwdKey === self.cwdKey;
  const isOpen = lead.kind !== 'subagent' && openKeys.has(lead.cwdKey);
  const typing = group.some(
    (s) => s.running && ((now - s.lastToolAt < TYPING_TOOL_MS && s.lastToolAt > 0) || now - s.lastPromptAt < TYPING_PROMPT_MS),
  );
  const idle = now - lastEventAt;
  const status: BuddyStatus =
    lead.kind === 'subagent' ? (running ? 'online' : idle < 2 * MIN ? 'away' : 'offline') : windowStatus(running, idle, isSelf, isOpen);
  return {
    id,
    kind: lead.kind === 'subagent' ? 'subagent' : 'window',
    displayName: buddyNameFor(lead, self),
    status,
    personalMessage: messageFor(lead),
    typing,
    running,
    isSelf,
    workflowId: lead.workflowId,
    avatarSeed: id,
    lastEventAt,
  };
}

/** True when the buddy for this group has aged out and should be dropped. */
export function isExpired(group: SessionState[], now: number, self: SelfInfo): boolean {
  const lead = group[0]!;
  if (group.some((s) => s.running)) return false;
  const idle = now - Math.max(...group.map((s) => s.lastEventAt));
  if (lead.kind === 'subagent') return idle > 10 * MIN;
  return lead.cwdKey !== self.cwdKey && idle > 120 * MIN;
}

export function groupSessions(sessions: Iterable<SessionState>): Map<string, SessionState[]> {
  const groups = new Map<string, SessionState[]>();
  for (const s of sessions) {
    if (s.kind === 'pending') continue;
    const id = buddyIdFor(s);
    const list = groups.get(id);
    if (list) list.push(s);
    else groups.set(id, [s]);
  }
  return groups;
}

export function buildSnapshot(
  sessions: Iterable<SessionState>,
  now: number,
  self: SelfInfo,
  openWindows: ReadonlyMap<string, OpenWindowEntry> = new Map(),
): CrewBuddyView[] {
  const views: CrewBuddyView[] = [];
  const openKeys = new Set(openWindows.keys());
  const selfId = `window:${self.cwdKey}`;
  for (const [id, group] of groupSessions(sessions)) {
    if (!isExpired(group, now, self) || id === selfId || openKeys.has(group[0]!.cwdKey)) {
      views.push(build(group, now, self, openKeys));
    }
  }
  for (const [key, w] of openWindows) {
    const id = `window:${key}`;
    if (views.some((v) => v.id === id)) continue;
    const isSelf = key === self.cwdKey;
    views.push({
      id,
      kind: 'window',
      displayName: isSelf ? `Kiro @ ${self.name}` : `Kiro @ ${w.name}`.slice(0, 80),
      status: 'online',
      personalMessage: 'Waiting for your next prompt',
      typing: false,
      running: false,
      isSelf,
      workflowId: null,
      avatarSeed: id,
      lastEventAt: w.updatedAt,
    });
  }
  if (!views.some((v) => v.isSelf)) {
    views.push({
      id: selfId,
      kind: 'window',
      displayName: `Kiro @ ${self.name}`,
      status: openKeys.has(self.cwdKey) ? 'online' : 'away',
      personalMessage: 'Waiting for your next prompt',
      typing: false,
      running: false,
      isSelf: true,
      workflowId: null,
      avatarSeed: selfId,
      lastEventAt: 0,
    });
  }
  views.sort(
    (a, b) => Number(b.isSelf) - Number(a.isSelf) || Number(b.running) - Number(a.running) || b.lastEventAt - a.lastEventAt,
  );
  return views.slice(0, MAX_BUDDIES);
}

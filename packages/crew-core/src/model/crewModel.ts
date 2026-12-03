import type { CrewActivity, CrewBuddyView, CrewUiEvent, StreamRecord } from '@kiro-live-messenger/protocol';
import type { OpenWindowEntry } from '../windows/registry';
import { buddyIdFor, buddyNameFor, buildSnapshot, groupSessions, isExpired, selfInfo } from './buddies';
import type { SelfInfo } from './buddies';
import { applyToSession, matchesWorkspace, newSession } from './session';
import type { SessionState } from './session';
import { toSummary } from './summary';

export interface CrewModelOptions {
  now: () => number;
  selfCwd: string | null;
  selfName: string;
  selfCwdKeyOverride?: string;
}

const PENDING_RESOLVE_MS = 5000;
const STALE_RUN_MS = 30 * 60_000;
const MAX_SESSIONS = 500;

export class CrewModel {
  private readonly sessions = new Map<string, SessionState>();
  private readonly openWindows = new Map<string, OpenWindowEntry>();
  private readonly seen = new Set<string>();
  private readonly self: SelfInfo;

  constructor(private readonly opts: CrewModelOptions) {
    const base = selfInfo(opts.selfCwd, opts.selfName);
    this.self = opts.selfCwdKeyOverride ? { ...base, cwdKey: opts.selfCwdKeyOverride } : base;
  }

  selfCwdKey(): string {
    return this.self.cwdKey;
  }

  /** Merges open Kiro IDE windows from disk registry and emits `signedIn` for newly opened external windows. */
  setOpenWindows(entries: OpenWindowEntry[], silent = false): CrewUiEvent[] {
    const next = new Map<string, OpenWindowEntry>();
    for (const e of entries) {
      const prev = next.get(e.cwdKey);
      if (!prev || e.updatedAt > prev.updatedAt) next.set(e.cwdKey, e);
    }
    const events: CrewUiEvent[] = [];
    for (const [key, w] of next) {
      const buddyId = `window:${key}`;
      if (this.seen.has(buddyId)) continue;
      this.seen.add(buddyId);
      if (!silent && key !== this.self.cwdKey) {
        events.push({ kind: 'signedIn', buddyId, displayName: `Kiro @ ${w.name}`.slice(0, 80) });
      }
    }
    const activeGroups = groupSessions(this.sessions.values());
    for (const prevKey of this.openWindows.keys()) {
      if (next.has(prevKey)) continue;
      const buddyId = `window:${prevKey}`;
      if (!activeGroups.has(buddyId)) this.seen.delete(buddyId);
    }
    this.openWindows.clear();
    for (const [k, v] of next) this.openWindows.set(k, v);
    return events;
  }

  cwdForBuddy(buddyId: string): string | null {
    if (!buddyId.startsWith('window:')) return null;
    const key = buddyId.slice(7);
    const fromOpen = this.openWindows.get(key)?.cwd;
    if (fromOpen) return fromOpen;
    if (key === this.self.cwdKey && this.opts.selfCwd) return this.opts.selfCwd;
    for (const s of this.sessions.values()) {
      if (s.cwdKey === key && s.cwd) return s.cwd;
    }
    return null;
  }

  apply(records: StreamRecord[], replay: boolean): CrewUiEvent[] {
    const events: CrewUiEvent[] = [];
    for (const rec of records) this.applyOne(rec, replay, events);
    return replay ? [] : events;
  }

  tick(): CrewUiEvent[] {
    const now = this.opts.now();
    const events: CrewUiEvent[] = [];
    for (const s of this.sessions.values()) {
      if (s.kind === 'pending' && now - s.firstSeenAt >= PENDING_RESOLVE_MS) s.kind = 'window';
      if (s.running && now - s.lastEventAt >= STALE_RUN_MS) s.running = false;
      this.announce(s, false, events);
    }
    this.dropExpired(now);
    return events;
  }

  snapshot(): CrewBuddyView[] {
    return buildSnapshot(this.sessions.values(), this.opts.now(), this.self, this.openWindows);
  }

  activity(): CrewActivity {
    let runningCount = 0;
    let windowRunning = false;
    for (const s of this.sessions.values()) {
      if (!s.running) continue;
      runningCount++;
      if (matchesWorkspace(s.cwdKey, this.self.cwdKey)) windowRunning = true;
    }
    return { anyRunning: runningCount > 0, windowRunning, runningCount };
  }

  private applyOne(rec: StreamRecord, replay: boolean, events: CrewUiEvent[]): void {
    let s = this.sessions.get(rec.sessionId);
    if (!s) {
      if (this.sessions.size >= MAX_SESSIONS) return;
      s = newSession(rec.sessionId, rec.at);
      this.sessions.set(rec.sessionId, s);
    }
    const effect = applyToSession(s, rec);
    this.announce(s, replay, events);
    if (replay) return;
    const buddyId = buddyIdFor(s);
    const displayName = buddyNameFor(s, this.self);
    if (effect.prompt === 'user' && s.kind === 'window') events.push({ kind: 'taskStarted', buddyId, displayName });
    else if (effect.prompt === 'orchestrator') {
      events.push({ kind: 'workflowActivity', buddyId, displayName, label: 'Workflow update' });
    } else if (effect.prompt === 'workflow') {
      events.push({ kind: 'workflowActivity', buddyId, displayName, label: 'Started a workflow step' });
    }
    if (effect.nudge) events.push({ kind: 'nudge', buddyId, displayName, reason: 'testFailed' });
    if (effect.ended) {
      const { startedAt, endedAt, stats } = effect.ended;
      events.push({ kind: 'summary', summary: toSummary(buddyId, displayName, startedAt, endedAt, stats) });
    }
  }

  private announce(s: SessionState, replay: boolean, events: CrewUiEvent[]): void {
    if (s.kind === 'pending') return;
    const buddyId = buddyIdFor(s);
    if (this.seen.has(buddyId)) return;
    this.seen.add(buddyId);
    const isSelf = s.kind !== 'subagent' && s.cwdKey === this.self.cwdKey;
    if (!replay && !isSelf) events.push({ kind: 'signedIn', buddyId, displayName: buddyNameFor(s, this.self) });
  }

  private dropExpired(now: number): void {
    for (const group of groupSessions(this.sessions.values()).values()) {
      const key = group[0]!.cwdKey;
      if (this.openWindows.has(key) || !isExpired(group, now, this.self)) continue;
      for (const s of group) this.sessions.delete(s.id);
      this.seen.delete(buddyIdFor(group[0]!));
    }
  }
}

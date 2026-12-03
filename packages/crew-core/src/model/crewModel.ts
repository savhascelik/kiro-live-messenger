import type { CrewActivity, CrewBuddyView, CrewUiEvent, StreamRecord } from '@kiro-live-messenger/protocol';
import { buddyIdFor, buddyNameFor, buildSnapshot, groupSessions, isExpired, selfInfo } from './buddies';
import type { SelfInfo } from './buddies';
import { applyToSession, newSession } from './session';
import type { SessionState } from './session';
import { toSummary } from './summary';

export interface CrewModelOptions {
  now: () => number;
  selfCwd: string | null;
  selfName: string;
}

const PENDING_RESOLVE_MS = 5000;
const STALE_RUN_MS = 30 * 60_000;
const MAX_SESSIONS = 500;

export class CrewModel {
  private readonly sessions = new Map<string, SessionState>();
  private readonly seen = new Set<string>();
  private readonly self: SelfInfo;

  constructor(private readonly opts: CrewModelOptions) {
    this.self = selfInfo(opts.selfCwd, opts.selfName);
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
    return buildSnapshot(this.sessions.values(), this.opts.now(), this.self);
  }

  activity(): CrewActivity {
    let runningCount = 0;
    for (const s of this.sessions.values()) if (s.running) runningCount++;
    return { anyRunning: runningCount > 0, runningCount };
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
      if (!isExpired(group, now, this.self)) continue;
      for (const s of group) this.sessions.delete(s.id);
      this.seen.delete(buddyIdFor(group[0]!));
    }
  }
}

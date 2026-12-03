import type { CrewActivity, EffectiveStatus, StatusMode } from '@kiro-live-messenger/protocol';

export interface StatusOptions {
  now: () => number;
  finishGraceMs?: number;
  mode: StatusMode;
}

export interface StatusResult {
  effective: EffectiveStatus;
  changed: boolean;
  allFinished: boolean;
}

export class StatusMachine {
  private mode: StatusMode;
  private latched = false;
  private anyRunning = false;
  private finishAt: number | null = null;
  private last: EffectiveStatus;
  private readonly grace: number;

  constructor(private readonly opts: StatusOptions) {
    this.mode = opts.mode;
    this.grace = opts.finishGraceMs ?? 3000;
    this.last = this.compute();
  }

  setMode(mode: StatusMode): StatusResult {
    this.mode = mode;
    return this.settle(false);
  }

  update(activity: CrewActivity): StatusResult {
    this.anyRunning = activity.anyRunning;
    if (activity.anyRunning) {
      this.latched = true;
      this.finishAt = null;
    } else if (this.latched && this.finishAt === null) {
      this.finishAt = this.opts.now() + this.grace;
    }
    return this.settle(true);
  }

  tick(): StatusResult {
    return this.settle(true);
  }

  private settle(checkFinish: boolean): StatusResult {
    let allFinished = false;
    if (checkFinish && this.latched && !this.anyRunning && this.finishAt !== null && this.opts.now() >= this.finishAt) {
      this.latched = false;
      this.finishAt = null;
      allFinished = true;
    }
    const effective = this.compute();
    const changed = effective !== this.last;
    this.last = effective;
    return { effective, changed, allFinished };
  }

  private compute(): EffectiveStatus {
    if (this.mode === 'auto') return this.latched ? 'online' : 'busy';
    return this.mode;
  }
}

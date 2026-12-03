import { StatusMachine } from '@kiro-live-messenger/crew-core';
import type { StatusResult } from '@kiro-live-messenger/crew-core';
import type { CrewActivity, EffectiveStatus, NetworkState, StatusMode, StatusState } from '@kiro-live-messenger/protocol';
import type { HostToWebview } from '@kiro-live-messenger/protocol';

export interface StatusBarLike {
  text: string;
  tooltip: unknown;
  show(): void;
}

export interface StatusDeps {
  now(): number;
  mode: StatusMode;
  bar: StatusBarLike;
  network(): NetworkState;
  isFocused(): boolean;
  notifyEnabled(): boolean;
  post(msg: HostToWebview): void;
  showInfo(message: string, action: string): PromiseLike<string | undefined>;
  openPanel(): void;
  writeMode(mode: StatusMode): PromiseLike<void>;
  onEffective(effective: EffectiveStatus): void;
}

export const FINISHED_MESSAGE = 'Kiro finished in every window. Focus shield is back on.';
const LABEL: Record<EffectiveStatus, string> = {
  online: '$(pass-filled) Available',
  busy: '$(circle-slash) Busy',
  offline: '$(eye-closed) Appear Offline',
};
const MODE_NAME: Record<StatusMode, string> = {
  auto: 'Auto: Open While Kiro Works',
  online: 'Online',
  busy: 'Busy',
  offline: 'Appear Offline',
};

/** Owns the status machine, the status bar item and the "Kiro finished" notification. */
export class StatusService {
  private readonly machine: StatusMachine;
  private mode: StatusMode;
  private effective: EffectiveStatus;
  private anyRunning = false;
  private windowRunning = false;
  private unread = 0;
  private selfRan = false;

  constructor(private readonly deps: StatusDeps) {
    this.mode = deps.mode;
    this.machine = new StatusMachine({ now: deps.now, mode: deps.mode });
    this.effective = this.machine.tick().effective;
    this.render();
  }

  getEffective(): EffectiveStatus {
    return this.effective;
  }

  getMode(): StatusMode {
    return this.mode;
  }

  /** Writes the global setting; every window follows through its configuration listener. */
  setMode(mode: StatusMode): PromiseLike<void> {
    return this.deps.writeMode(mode);
  }

  /** Called when the setting changed in any window. */
  applyMode(mode: StatusMode): void {
    this.mode = mode;
    this.handle(this.machine.setMode(mode));
  }

  noteSelfRunning(): void {
    this.selfRan = true;
  }

  update(activity: CrewActivity): void {
    const windowChanged = activity.windowRunning !== this.windowRunning;
    this.anyRunning = activity.anyRunning;
    this.windowRunning = activity.windowRunning;
    this.handle(this.machine.update(activity), windowChanged);
  }

  tick(): void {
    this.handle(this.machine.tick());
  }

  setUnread(count: number): void {
    this.unread = count;
    this.render();
  }

  state(): StatusState {
    return {
      mode: this.mode,
      effective: this.effective,
      anyRunning: this.anyRunning,
      windowRunning: this.windowRunning,
      network: this.deps.network(),
    };
  }

  publish(): void {
    this.deps.post({ type: 'status', status: this.state() });
    this.render();
  }

  private handle(result: StatusResult, forcePublish = false): void {
    const changed = result.changed || result.effective !== this.effective;
    this.effective = result.effective;
    if (changed) this.deps.onEffective(result.effective);
    if (changed || result.allFinished || forcePublish) this.publish();
    if (result.allFinished) this.finished();
  }

  private finished(): void {
    this.deps.post({ type: 'crew/event', event: { kind: 'allFinished', at: this.deps.now() } });
    const ran = this.selfRan;
    this.selfRan = false;
    if (this.mode !== 'auto' || !this.deps.notifyEnabled()) return;
    if (!this.deps.isFocused() && !ran) return;
    void this.deps.showInfo(FINISHED_MESSAGE, 'Open Messenger').then((pick) => {
      if (pick === 'Open Messenger') this.deps.openPanel();
    });
  }

  private render(): void {
    const unread = this.unread > 0 ? ` $(comment) ${this.unread}` : '';
    this.deps.bar.text = `${LABEL[this.effective]}${unread}`;
    this.deps.bar.tooltip = `Kiro Live Messenger: ${MODE_NAME[this.mode]}. Click to change.`;
    this.deps.bar.show();
  }
}
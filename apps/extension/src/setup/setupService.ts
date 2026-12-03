import { checkNode, getInstallStatus, installHook, messengerPaths, removeHook } from '@kiro-live-messenger/crew-core';
import type { CommandRunner } from '@kiro-live-messenger/crew-core';
import type { InstallStatus, NoticeCode, SetupState } from '@kiro-live-messenger/protocol';
import type { Logger } from '../log';

export interface Memento {
  get(key: string): unknown;
  update(key: string, value: unknown): PromiseLike<void>;
}

export interface SetupDeps {
  homeDir: string;
  version: string;
  isTrusted(): boolean;
  readRecorder(): Promise<Buffer>;
  run: CommandRunner;
  state: Memento;
  log: Logger;
  publish(state: SetupState): void;
  notice(level: 'info' | 'error', code: NoticeCode): void;
  showInfo(message: string, action?: string): PromiseLike<string | undefined>;
  revealPanel(): void;
  onInstallChanged(status: InstallStatus): void;
  pollMs?: number;
}

const REVEALED = 'klm.revealed';
const UPDATE_OFFERED = 'klm.updateOfferedFor';
const DEFAULT_POLL_MS = 3000;

/** Owns the hook install lifecycle. Nothing is written before an explicit install or update. */
export class SetupService {
  private recorder: Buffer | null = null;
  private nodeVersion: string | null = null;
  private nodeOk: boolean | null = null;
  private working = false;
  private disposed = false;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private lastInstall: InstallStatus = 'missing';

  constructor(private readonly deps: SetupDeps) {}

  installStatus(): InstallStatus {
    return this.lastInstall;
  }

  state(): SetupState {
    const p = messengerPaths(this.deps.homeDir);
    return {
      trusted: this.deps.isTrusted(),
      nodeVersion: this.nodeVersion,
      nodeOk: this.nodeOk,
      install: this.lastInstall,
      paths: { hookFile: p.hookFile, recorder: p.recorder, streamDir: p.streamDir },
      working: this.working,
    };
  }

  async init(): Promise<void> {
    try {
      this.recorder = await this.deps.readRecorder();
    } catch {
      this.deps.log.error('recorder_missing');
    }
    await this.checkNodeOnce();
    this.refresh();
    this.startPolling();
    if (this.deps.isTrusted() && this.deps.state.get(REVEALED) !== true) {
      await this.deps.state.update(REVEALED, true);
      this.deps.revealPanel();
    }
    if (this.lastInstall === 'outdated' && this.deps.state.get(UPDATE_OFFERED) !== this.deps.version) {
      await this.deps.state.update(UPDATE_OFFERED, this.deps.version);
      const pick = await this.deps.showInfo('Kiro Live Messenger has a newer Kiro hook recorder.', 'Update');
      if (pick === 'Update') await this.install();
    }
  }

  /** Recomputes the install status and publishes the state. */
  refresh(): void {
    this.lastInstall = this.computeInstall();
    this.deps.publish(this.state());
    this.deps.onInstallChanged(this.lastInstall);
  }

  /** Checks disk and calls refresh() only when another window installed or removed the hook. */
  checkDisk(): void {
    if (this.working || !this.recorder) return;
    if (this.computeInstall() !== this.lastInstall) this.refresh();
  }

  dispose(): void {
    this.disposed = true;
    if (this.pollTimer !== null) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  async install(): Promise<void> {
    if (!this.deps.isTrusted()) return this.deps.notice('error', 'untrusted_workspace');
    this.setWorking(true);
    try {
      await this.checkNodeOnce(true);
      if (this.nodeOk !== true) return this.deps.notice('error', 'node_missing');
      if (!this.recorder) return this.deps.notice('error', 'install_failed');
      const result = installHook({ homeDir: this.deps.homeDir, recorderSource: this.recorder });
      if (!result.ok) {
        this.deps.log.warn('install_failed', { code: result.detail });
        return this.deps.notice('error', 'install_failed');
      }
      this.deps.notice('info', 'installed');
    } finally {
      this.working = false;
      this.refresh();
    }
  }

  update(): Promise<void> {
    return this.install();
  }

  async remove(): Promise<void> {
    this.setWorking(true);
    try {
      const result = removeHook({ homeDir: this.deps.homeDir });
      if (!result.ok) {
        this.deps.log.warn('remove_failed', { code: result.detail });
        return this.deps.notice('error', 'remove_failed');
      }
      this.deps.notice('info', 'removed');
      void this.deps.showInfo(
        `Removed the Kiro hook and recorder. Your activity history stays in ${result.keptStreamDir}.`,
      );
    } finally {
      this.working = false;
      this.refresh();
    }
  }

  private computeInstall(): InstallStatus {
    return this.recorder ? getInstallStatus({ homeDir: this.deps.homeDir, recorderSource: this.recorder }) : 'missing';
  }

  private startPolling(): void {
    const ms = this.deps.pollMs ?? DEFAULT_POLL_MS;
    if (this.disposed || this.pollTimer !== null || ms <= 0) return;
    this.pollTimer = setInterval(() => this.checkDisk(), ms);
    this.pollTimer.unref?.();
  }

  private setWorking(working: boolean): void {
    this.working = working;
    this.deps.publish(this.state());
  }

  private async checkNodeOnce(force = false): Promise<void> {
    if (!force && this.nodeOk !== null) return;
    const result = await checkNode(this.deps.run);
    this.nodeOk = result.ok;
    this.nodeVersion = result.version;
    this.deps.log.info('node_check', { ok: result.ok });
  }
}

import crypto from 'node:crypto';
import fs from 'node:fs';
import { appendInboxEntry, cwdKeyFromBuddyId } from '@kiro-live-messenger/crew-core';
import type { InboxEntry } from '@kiro-live-messenger/crew-core';
import type { HostToWebview, NoticeCode } from '@kiro-live-messenger/protocol';
import type { KiroCliFailure, KiroCliRunner } from './kiroCliRunner';

export interface CrewDispatchDeps {
  inboxDir: string;
  now(): number;
  selfCwdKey: string;
  selfLabel: string;
  isTrusted(): boolean;
  cwdForBuddy(buddyId: string): string | null;
  labelForBuddy(buddyId: string): string;
  post(msg: HostToWebview): void;
  notice(level: 'info' | 'error', code: NoticeCode): void;
  openChatInput(text: string): PromiseLike<void>;
  copyClipboard(text: string): PromiseLike<void>;
  showInfo(message: string): PromiseLike<unknown>;
  runCli: KiroCliRunner;
}

const CLIPBOARD_NOTE = 'Prompt copied to clipboard — paste in Kiro chat';
const CLI_FAILURE: Record<KiroCliFailure, string> = {
  unavailable: 'Kiro CLI (kiro-cli) was not found. Install it, or use "Send to Kiro Window" to open the prompt in Kiro IDE chat.',
  signed_out: 'Kiro CLI is not signed in. Run "kiro-cli login" in a terminal yourself, or use "Send to Kiro Window".',
  timeout: 'Kiro CLI did not answer within 30 s. Use "Send to Kiro Window" to open the prompt in Kiro IDE chat.',
  empty: 'Kiro CLI returned no answer. Use "Send to Kiro Window" to open the prompt in Kiro IDE chat.',
};
function isDirectory(dir: string): boolean {
  try {
    return fs.statSync(dir).isDirectory();
  } catch {
    return false;
  }
}

/** Local IPC prompt dispatch & Kiro CLI bridge for Crew windows (never touches network). */
export class CrewDispatch {
  constructor(private readonly deps: CrewDispatchDeps) {}

  async sendPrompt(targetBuddyId: string, rawText: string, mode: 'chat' | 'cli'): Promise<void> {
    const text = rawText.trim().slice(0, 1000);
    if (!text) return;
    const d = this.deps;
    d.post({ type: 'crew/promptMessage', buddyId: targetBuddyId, from: 'You', text, role: 'user', at: d.now() });

    if (mode === 'cli') return this.askCli(targetBuddyId, text);

    const targetKey = cwdKeyFromBuddyId(targetBuddyId);
    if (!targetKey) return;
    if (targetKey === d.selfCwdKey) {
      const detail = await this.deliverLocal(text);
      d.post({ type: 'crew/promptMessage', buddyId: targetBuddyId, from: d.selfLabel, text: detail, role: 'system', at: d.now() });
      return;
    }
    const ok = appendInboxEntry(d.inboxDir, targetKey, {
      id: crypto.randomUUID(),
      kind: 'prompt',
      fromCwdKey: d.selfCwdKey,
      fromName: d.selfLabel,
      text,
      at: d.now(),
    });
    if (!ok) {
      d.post({
        type: 'crew/promptMessage',
        buddyId: targetBuddyId,
        from: d.labelForBuddy(targetBuddyId),
        text: 'Could not write to local window inbox.',
        role: 'system',
        at: d.now(),
      });
    }
  }

  async onInboxEntry(entry: InboxEntry): Promise<void> {
    const d = this.deps;
    const senderBuddyId = `window:${entry.fromCwdKey}`;
    if (entry.kind === 'ack') {
      d.post({ type: 'crew/promptMessage', buddyId: senderBuddyId, from: entry.fromName, text: entry.detail, role: 'system', at: d.now() });
      return;
    }
    d.post({ type: 'crew/promptMessage', buddyId: senderBuddyId, from: entry.fromName, text: entry.text, role: 'user', at: entry.at });
    const detail = await this.deliverLocal(entry.text);
    d.post({ type: 'crew/promptMessage', buddyId: senderBuddyId, from: d.selfLabel, text: detail, role: 'system', at: d.now() });
    appendInboxEntry(d.inboxDir, entry.fromCwdKey, {
      id: crypto.randomUUID(),
      kind: 'ack',
      fromCwdKey: d.selfCwdKey,
      fromName: d.selfLabel,
      detail,
      at: d.now(),
    });
  }

  private async askCli(targetBuddyId: string, text: string): Promise<void> {
    const d = this.deps;
    const label = d.labelForBuddy(targetBuddyId);
    if (!d.isTrusted()) {
      d.notice('error', 'untrusted_workspace');
      d.post({ type: 'crew/promptMessage', buddyId: targetBuddyId, from: label, text: 'Workspace must be trusted to run Kiro CLI.', role: 'system', at: d.now() });
      return;
    }
    const cwd = d.cwdForBuddy(targetBuddyId);
    if (!cwd || !isDirectory(cwd)) {
      d.post({ type: 'crew/promptMessage', buddyId: targetBuddyId, from: label, text: 'Target workspace folder is not available on disk.', role: 'system', at: d.now() });
      return;
    }
    const res = await d.runCli(cwd, text, 30_000);
    const reply = res.ok ? res.text : CLI_FAILURE[res.reason];
    d.post({ type: 'crew/promptMessage', buddyId: targetBuddyId, from: label, text: reply, role: 'assistant', at: d.now() });
  }

  private async deliverLocal(text: string): Promise<string> {
    try {
      await this.deps.openChatInput(text);
      return 'Opened in Kiro chat input — review and press Enter to run.';
    } catch {
      try {
        await this.deps.copyClipboard(text);
      } catch {
        /* ignore */
      }
      void this.deps.showInfo(CLIPBOARD_NOTE);
      return `${CLIPBOARD_NOTE}.`;
    }
  }
}

import * as vscode from 'vscode';
import type { StatusMode } from '@kiro-live-messenger/protocol';
import type { NetService } from './net/netService';
import type { SetupService } from './setup/setupService';
import type { StatusService } from './status/statusService';

export interface CommandDeps {
  setup: SetupService;
  status: StatusService;
  net: NetService;
  toggleDemo(): void;
  openWebsite(): void;
}

const MODES: { label: string; description: string; mode: StatusMode }[] = [
  { label: '$(sync) Auto: Open While Kiro Works', description: 'Available while Kiro runs, Busy otherwise', mode: 'auto' },
  { label: '$(pass-filled) Online', description: 'Chat and Nudge open', mode: 'online' },
  { label: '$(circle-slash) Busy', description: 'Focus shield', mode: 'busy' },
  { label: '$(eye-closed) Appear Offline', description: 'Disconnected, no network traffic', mode: 'offline' },
];

export function registerCommands(context: vscode.ExtensionContext, d: CommandDeps): void {
  const reg = (id: string, fn: () => unknown): void => {
    context.subscriptions.push(vscode.commands.registerCommand(`kiroLiveMessenger.${id}`, fn));
  };
  reg('open', () => vscode.commands.executeCommand('kiroLiveMessenger.panel.focus'));
  reg('setStatus', async () => {
    const pick = await vscode.window.showQuickPick(MODES, { placeHolder: 'Set your Kiro Live Messenger status' });
    if (pick) await d.status.setMode(pick.mode);
  });
  reg('installHook', () => d.setup.install());
  reg('updateHook', () => d.setup.update());
  reg('removeHook', () => d.setup.remove());
  reg('goOnline', async () => {
    await d.net.optIn();
    await d.status.setMode('online');
  });
  reg('goOffline', () => d.status.setMode('offline'));
  reg('toggleDemo', () => d.toggleDemo());
  reg('resetIdentity', () => d.net.resetIdentity());
  reg('openWebsite', () => d.openWebsite());
}
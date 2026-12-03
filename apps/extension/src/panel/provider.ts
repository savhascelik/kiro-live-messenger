import * as vscode from 'vscode';
import { isWebviewToHost } from '@kiro-live-messenger/protocol';
import type { WebviewToHost } from '@kiro-live-messenger/protocol';
import type { Logger } from '../log';
import type { PanelBridge } from './bridge';
import { buildHtml } from './html';
import { createNonce } from './nonce';

export const VIEW_ID = 'kiroLiveMessenger.panel';

export interface ProviderDeps {
  extensionUri: vscode.Uri;
  bridge: PanelBridge;
  log: Logger;
  onMessage(msg: WebviewToHost): void;
  onVisible(): void;
}

export class MessengerViewProvider implements vscode.WebviewViewProvider {
  private view: vscode.WebviewView | null = null;

  constructor(private readonly deps: ProviderDeps) {}

  get visible(): boolean {
    return this.view?.visible === true;
  }

  setBadge(count: number): void {
    if (!this.view) return;
    this.view.badge = count > 0 ? { value: count, tooltip: `${count} unread` } : undefined;
  }

  resolveWebviewView(view: vscode.WebviewView): void {
    const { extensionUri, bridge } = this.deps;
    const root = vscode.Uri.joinPath(extensionUri, 'dist', 'webview');
    this.view = view;
    view.webview.options = { enableScripts: true, localResourceRoots: [root] };
    view.webview.html = buildHtml({
      cspSource: view.webview.cspSource,
      nonce: createNonce(),
      scriptUri: view.webview.asWebviewUri(vscode.Uri.joinPath(root, 'webview.js')).toString(),
      styleUri: view.webview.asWebviewUri(vscode.Uri.joinPath(root, 'webview.css')).toString(),
    });
    bridge.attach({ post: (m) => void view.webview.postMessage(m) });
    const subs = [
      view.webview.onDidReceiveMessage((raw: unknown) => {
        if (!isWebviewToHost(raw)) return;
        if (raw.type === 'ready') bridge.markReady();
        else this.deps.onMessage(raw);
      }),
      view.onDidChangeVisibility(() => {
        if (view.visible) this.deps.onVisible();
      }),
    ];
    view.onDidDispose(() => {
      subs.forEach((s) => s.dispose());
      bridge.detach();
      if (this.view === view) this.view = null;
    });
    if (view.visible) this.deps.onVisible();
  }
}
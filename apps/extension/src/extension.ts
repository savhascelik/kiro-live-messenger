import os from 'node:os';
import * as vscode from 'vscode';
import { RelayClient, createWsSocket } from '@kiro-live-messenger/net-client';
import type { DemoMode, HostToWebview, NoticeCode } from '@kiro-live-messenger/protocol';
import { registerCommands } from './commands';
import { SECTION, SETTING, readSettings } from './config';
import type { SettingWriter } from './config';
import { CrewService } from './crew/crewService';
import { resolveDemoActive } from './demo';
import { createHandlers } from './handlers';
import { createLogger } from './log';
import { NetAlerts } from './net/alerts';
import { IDENTITY_KEY, SecretIdentityStore } from './net/secretIdentityStore';
import { NetService } from './net/netService';
import { WindowLeader } from './net/windowLeader';
import { PanelBridge } from './panel/bridge';
import { MessengerViewProvider, VIEW_ID } from './panel/provider';
import { routeWebviewMessage } from './panel/router';
import { SetupService } from './setup/setupService';
import { nodeRunner } from './setup/nodeRunner';
import { StatusService } from './status/statusService';

const HOMEPAGE = 'https://livemessenger.flownie.com';
const REPOSITORY = 'https://github.com/savhascelik/kiro-live-messenger';
let crew: CrewService | null = null;
let net: NetService | null = null;
let setupSvc: SetupService | null = null;
let windowLeader: WindowLeader | null = null;

export function activate(context: vscode.ExtensionContext): void {
  const channel = vscode.window.createOutputChannel('Kiro Live Messenger', { log: true });
  const log = createLogger({ info: (m) => channel.info(m), warn: (m) => channel.warn(m), error: (m) => channel.error(m) });
  const version = String((context.extension.packageJSON as { version?: unknown }).version ?? '1.0.0');
  const homeDir = os.homedir();
  const folder = vscode.workspace.workspaceFolders?.[0];
  const workspaceName = vscode.workspace.name ?? 'workspace';
  const settings = () => readSettings((key) => vscode.workspace.getConfiguration(SECTION).get(key));
  const write: SettingWriter = (key, value) =>
    vscode.workspace.getConfiguration(SECTION).update(key, value, vscode.ConfigurationTarget.Global);
  const showInfo = (message: string, action?: string) =>
    action ? vscode.window.showInformationMessage(message, action) : vscode.window.showInformationMessage(message);

  const leader = new WindowLeader({ homeDir, focused: () => vscode.window.state.focused });
  leader.init();
  windowLeader = leader;

  const bridge = new PanelBridge({
    log, now: Date.now,
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    clearTimeout: (h) => clearTimeout(h as NodeJS.Timeout),
  });
  const post = (msg: HostToWebview): void => bridge.post(msg);
  const notice = (level: 'info' | 'error', code: NoticeCode): void =>
    post({ type: 'net/notice', level, code, retryAfterMs: null });
  const openPanel = (): void => void vscode.commands.executeCommand(`${VIEW_ID}.focus`);
  const open = (url: string): void => void vscode.env.openExternal(vscode.Uri.parse(url));

  const bar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  bar.command = 'kiroLiveMessenger.setStatus';
  context.subscriptions.push(bar, channel);

  let initSent = false;
  const postSettings = (): void => {
    const s = settings();
    const ui = { sound: s.sound, notifyKiroFinished: s.notifyKiroFinished, demoMode: s.demoMode };
    const demoActive = resolveDemoActive(s.demoMode, setup.installStatus());
    if (initSent) return post({ type: 'settings', settings: ui, demoActive });
    initSent = true;
    post({ type: 'init', version, selfName: `Kiro @ ${workspaceName}`.slice(0, 80), settings: ui, demoActive });
  };

  const status: StatusService = new StatusService({
    now: Date.now, mode: settings().mode, bar, network: () => net!.networkState(),
    isFocused: () => vscode.window.state.focused, notifyEnabled: () => settings().notifyKiroFinished,
    post, showInfo, openPanel, writeMode: (mode) => write(SETTING.mode, mode), onEffective: () => net?.evaluate(),
  });
  const provider = new MessengerViewProvider({
    extensionUri: context.extensionUri, bridge, log,
    onMessage: (msg) => routeWebviewMessage(msg, handlers),
    onVisible: () => {
      net?.onViewVisible();
      status.setUnread(0);
      provider.setBadge(0);
      post({ type: 'ui/panelShown' });
    },
  });
  const netService = new NetService({
    version, settings, effective: () => status.getEffective(),
    identityStore: new SecretIdentityStore(context.secrets, log),
    createClient: (o) => new RelayClient({ ...o, createSocket: createWsSocket }),
    post,
    consent: {
      serverUrl: () => settings().network.serverUrl,
      showModal: (message, detail, button) => vscode.window.showWarningMessage(message, { modal: true, detail }, button),
    },
    enableNetwork: () => write(SETTING.networkEnabled, true),
    writePrefs: async (searchable, allowNudges) => {
      await write(SETTING.searchable, searchable);
      await write(SETTING.allowNudges, allowNudges);
    },
    writePersonalMessage: (text) => write(SETTING.personalMessage, text),
    confirmReset: async () =>
      (await vscode.window.showWarningMessage(
        'Delete your Kiro Live Messenger identity?',
        { modal: true, detail: 'Your @handle cannot be recovered.' },
        'Delete',
      )) === 'Delete',
    viewVisible: () => provider.visible,
    onUnread: (n) => {
      status.setUnread(n);
      provider.setBadge(n);
    },
    onState: () => status.publish(),
    alerts: new NetAlerts({
      panelVisible: () => provider.visible,
      windowFocused: () => vscode.window.state.focused,
      isLeader: () => leader.isLeader(),
      allowNudges: () => settings().network.allowNudges,
      showInfo: (message, action) => vscode.window.showInformationMessage(message, action),
      focusPanel: () => vscode.commands.executeCommand(`${VIEW_ID}.focus`),
      post,
      setTimeout: (fn, ms) => setTimeout(fn, ms),
    }),
    log,
  });
  net = netService;
  const setup: SetupService = new SetupService({
    homeDir, version, isTrusted: () => vscode.workspace.isTrusted,
    readRecorder: async () =>
      Buffer.from(await vscode.workspace.fs.readFile(vscode.Uri.joinPath(context.extensionUri, 'dist', 'recorder.mjs'))),
    run: nodeRunner, state: context.globalState, log,
    publish: (state) => post({ type: 'setup', setup: state }),
    notice, showInfo, revealPanel: openPanel,
    onInstallChanged: () => {
      postSettings();
      crew?.notifyChanged();
    },
  });
  setupSvc = setup;
  const crewService = new CrewService({
    homeDir, now: Date.now, selfCwd: folder?.uri.fsPath ?? null, selfName: workspaceName,
    isTrusted: () => vscode.workspace.isTrusted,
    post, notice, status, log,
    openChatInput: (text) =>
      vscode.commands.executeCommand('workbench.action.chat.open', { query: text, isPartialQuery: true }),
    copyClipboard: (text) => vscode.env.clipboard.writeText(text),
    showInfo: (message) => vscode.window.showInformationMessage(message),
    watchFolder: (dir, onChange, pattern = '*.jsonl') => {
      const w = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(vscode.Uri.file(dir), pattern));
      const subs = [w.onDidCreate(onChange), w.onDidChange(onChange), w.onDidDelete(onChange), w];
      return { dispose: () => subs.forEach((s) => s.dispose()) };
    },
  });
  crew = crewService;
  const handlers = createHandlers({
    setup, status, crew: crewService, net: netService, write,
    openSettings: () => void vscode.commands.executeCommand('workbench.action.openSettings', SECTION),
    openExternal: (target) => open(target === 'homepage' ? HOMEPAGE : REPOSITORY),
  });

  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(VIEW_ID, provider, { webviewOptions: { retainContextWhenHidden: true } }),
    vscode.window.onDidChangeWindowState((s) => leader.onFocusChange(s.focused)),
    context.secrets.onDidChange((e) => {
      if (e.key === IDENTITY_KEY) void netService.reloadIdentity();
    }),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (!e.affectsConfiguration(SECTION)) return;
      const s = settings();
      if (s.invalidServerUrl) {
        notice('error', 'invalid_server_url');
        log.warn('setting_invalid', { key: SETTING.serverUrl });
      }
      status.applyMode(s.mode);
      postSettings();
      netService.evaluate();
      status.publish();
    }),
    vscode.workspace.onDidGrantWorkspaceTrust(() => setup.refresh()),
    { dispose: () => deactivate() },
  );
  registerCommands(context, {
    setup, status, net: netService,
    openWebsite: () => open(HOMEPAGE),
    toggleDemo: () => {
      const s = settings();
      const next: DemoMode = resolveDemoActive(s.demoMode, setup.installStatus()) ? 'off' : 'on';
      void write(SETTING.demoMode, next);
    },
  });

  post({ type: 'setup', setup: setup.state() });
  status.publish();
  crewService.start();
  void setup.init().catch(() => {
    log.error('activate_failed', { service: 'setup' });
    if (!initSent) postSettings();
  });
  void netService.init().catch(() => log.error('activate_failed', { service: 'net' }));
}

export function deactivate(): void {
  crew?.dispose();
  net?.dispose();
  setupSvc?.dispose();
  windowLeader?.dispose();
  crew = net = setupSvc = windowLeader = null;
}

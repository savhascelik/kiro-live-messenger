import type { DemoMode, StatusMode, WebviewToHost } from '@kiro-live-messenger/protocol';

export interface Handlers {
  setup: { install(): void; update(): void; remove(): void };
  status: { setMode(mode: StatusMode): void };
  net: {
    optIn(): void;
    lobbyJoin(): void;
    lobbyLeave(): void;
    claimHandle(handle: string): void;
    setPrefs(searchable: boolean, allowNudges: boolean): void;
    setPersonalMessage(text: string): void;
    sayLobby(text: string): void;
    sendDm(to: string, text: string): void;
    nudge(to: string): void;
    search(query: string): void;
    contactAdd(handle: string): void;
    contactRespond(handle: string, accept: boolean): void;
    contactRemove(handle: string): void;
    block(handle: string): void;
    unblock(handle: string): void;
  };
  settings: { set(key: 'sound' | 'notifyKiroFinished', value: boolean): void; setDemo(value: DemoMode): void };
  openSettings(): void;
  openExternal(target: 'homepage' | 'repository'): void;
}

/** Dispatches an already validated webview message. `ready` is handled by the provider. */
export function routeWebviewMessage(msg: WebviewToHost, h: Handlers): void {
  switch (msg.type) {
    case 'ready':
      return;
    case 'setup/install':
      return h.setup.install();
    case 'setup/update':
      return h.setup.update();
    case 'setup/remove':
      return h.setup.remove();
    case 'status/setMode':
      return h.status.setMode(msg.mode);
    case 'net/optIn':
      return h.net.optIn();
    case 'net/lobbyJoin':
      return h.net.lobbyJoin();
    case 'net/lobbyLeave':
      return h.net.lobbyLeave();
    case 'net/claimHandle':
      return h.net.claimHandle(msg.handle);
    case 'net/setPrefs':
      return h.net.setPrefs(msg.searchable, msg.allowNudges);
    case 'net/setPersonalMessage':
      return h.net.setPersonalMessage(msg.text);
    case 'net/sendLobby':
      return h.net.sayLobby(msg.text);
    case 'net/sendDm':
      return h.net.sendDm(msg.to, msg.text);
    case 'net/nudge':
      return h.net.nudge(msg.to);
    case 'net/search':
      return h.net.search(msg.query);
    case 'net/contactAdd':
      return h.net.contactAdd(msg.handle);
    case 'net/contactRespond':
      return h.net.contactRespond(msg.handle, msg.accept);
    case 'net/contactRemove':
      return h.net.contactRemove(msg.handle);
    case 'net/block':
      return h.net.block(msg.handle);
    case 'net/unblock':
      return h.net.unblock(msg.handle);
    case 'settings/set':
      return h.settings.set(msg.key, msg.value);
    case 'settings/setDemo':
      return h.settings.setDemo(msg.value);
    case 'openSettings':
      return h.openSettings();
    case 'openExternal':
      return h.openExternal(msg.target);
  }
}
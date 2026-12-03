import type { ClientFrame, PresenceStatus } from '@kiro-live-messenger/protocol';
import { RelayConnection } from './connection';
import type { Prefs } from './connection';
import type { Prepared } from './outbound';

export type { ConnectParams, Prefs, RelayClientEvent, RelayClientOptions } from './connection';

const MAX_REMEMBERED_SEARCHES = 50;

export class RelayClient extends RelayConnection {
  setStatus(status: PresenceStatus, pm: string): void {
    if (this.params) this.params = { ...this.params, status, pm };
    this.sendIfConnected({ t: 'status', status, pm });
  }

  setPrefs(prefs: Prefs): void {
    if (this.params) this.params = { ...this.params, prefs };
    this.sendIfConnected({ t: 'prefs', searchable: prefs.searchable, allowNudges: prefs.allowNudges });
  }

  joinLobby(): void {
    this.lobbyWanted = true;
    this.sendIfConnected({ t: 'lobby_join' });
  }

  leaveLobby(): void {
    this.lobbyWanted = false;
    this.sendIfConnected({ t: 'lobby_leave' });
  }

  sayLobby(text: string): boolean {
    return this.request(this.guard.prepareChat(text), (id, v) => ({ t: 'lobby_say', id, text: v }));
  }

  sendDm(to: string, text: string): boolean {
    return this.request(this.guard.prepareChat(text), (id, v) => ({ t: 'dm', id, to, text: v }));
  }

  nudge(to: string): boolean {
    return this.request(this.guard.prepareNudge(to), (id, v) => ({ t: 'nudge', id, to: v }));
  }

  search(query: string): boolean {
    return this.request(this.guard.prepareSearch(query), (id, v) => {
      this.searches.set(id, v);
      if (this.searches.size > MAX_REMEMBERED_SEARCHES) this.searches.delete(this.searches.keys().next().value as string);
      return { t: 'search', id, query: v };
    });
  }

  addContact(handle: string): boolean {
    return this.request(this.guard.prepareContact(handle), (id, v) => ({ t: 'contact_add', id, handle: v }));
  }

  respondContact(handle: string, accept: boolean): boolean {
    return this.sendIfConnected({ t: 'contact_respond', handle, accept }, true);
  }

  removeContact(handle: string): void {
    this.sendIfConnected({ t: 'contact_remove', handle }, true);
  }

  block(handle: string): void {
    this.sendIfConnected({ t: 'block', handle }, true);
  }

  unblock(handle: string): void {
    this.sendIfConnected({ t: 'unblock', handle }, true);
  }

  searchQuery(id: string): string {
    return this.searches.get(id) ?? '';
  }

  protected request<T>(prepared: Prepared<T>, build: (id: string, value: T) => ClientFrame): boolean {
    if (!prepared.ok) return this.notice(prepared.code, prepared.retryAfterMs);
    if (this.state !== 'connected') return this.notice('connection_lost', null);
    return this.sendFrame(build(`c${(this.counter++).toString(36)}`, prepared.value));
  }

  protected sendIfConnected(frame: ClientFrame, report = false): boolean {
    if (this.state === 'connected') return this.sendFrame(frame);
    return report ? this.notice('connection_lost', null) : false;
  }

}

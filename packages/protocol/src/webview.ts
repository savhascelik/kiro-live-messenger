import type { CrewActivity, CrewBuddyView, CrewUiEvent } from './crew';
import type { ChatMsg, HelloErrorCode, RelayErrorCode, UserPresence } from './relay';
import type { StatusMode, StatusState } from './status';

export type InstallStatus = 'missing' | 'current' | 'outdated';
export type DemoMode = 'auto' | 'on' | 'off';

export interface SetupState {
  trusted: boolean;
  nodeVersion: string | null;
  nodeOk: boolean | null;
  install: InstallStatus;
  paths: { hookFile: string; recorder: string; streamDir: string }; // local display only
  working: boolean;
}
export interface UiSettings {
  sound: boolean;
  notifyKiroFinished: boolean;
  demoMode: DemoMode;
}
export type NoticeCode =
  | RelayErrorCode
  | HelloErrorCode
  | 'network_disabled'
  | 'consent_declined'
  | 'connection_lost'
  | 'invalid_handle'
  | 'invalid_server_url'
  | 'install_failed'
  | 'remove_failed'
  | 'node_missing'
  | 'untrusted_workspace'
  | 'installed'
  | 'removed'
  | 'delivered';

export type HostToWebview =
  | { type: 'init'; version: string; selfName: string; settings: UiSettings; demoActive: boolean }
  | { type: 'setup'; setup: SetupState }
  | { type: 'settings'; settings: UiSettings; demoActive: boolean }
  | { type: 'crew/snapshot'; buddies: CrewBuddyView[]; activity: CrewActivity } // buddies <= 50
  | { type: 'crew/event'; event: CrewUiEvent }
  | { type: 'crew/promptMessage'; buddyId: string; from: string; text: string; role: 'user' | 'assistant' | 'system'; at: number }
  | { type: 'status'; status: StatusState }
  | { type: 'net/contacts'; contacts: UserPresence[]; requestsIn: string[]; blocked: string[] }
  | { type: 'net/directory'; users: UserPresence[] }
  | { type: 'net/presence'; user: UserPresence }
  | { type: 'net/message'; msg: ChatMsg; own: boolean }
  /** Host asks the panel to open a contact's chat or pending request (from an IDE notification). */
  | { type: 'ui/openContact'; handle: string; view: 'chat' | 'request' }
  /** Host notifies the webview that the Messenger side panel was just revealed. */
  | { type: 'ui/panelShown' }
  | { type: 'net/nudge'; from: string }
  | { type: 'net/contactRequest'; from: string }
  | { type: 'net/searchResults'; query: string; results: UserPresence[] }
  | { type: 'net/notice'; level: 'info' | 'error'; code: NoticeCode; retryAfterMs: number | null };

export type WebviewToHost =
  | { type: 'ready' }
  | { type: 'net/optIn' }
  | { type: 'net/signIn'; handle: string; searchable: boolean; allowNudges: boolean }
  | { type: 'crew/sendPrompt'; targetBuddyId: string; text: string; mode: 'chat' | 'cli' }
  | { type: 'crew/simulatePrompt' }
  | { type: 'setup/install' }
  | { type: 'setup/remove' }
  | { type: 'setup/update' }
  | { type: 'openSettings' }
  | { type: 'status/setMode'; mode: StatusMode }
  | { type: 'net/claimHandle'; handle: string } // <= 32 chars, host normalizes
  | { type: 'net/setPrefs'; searchable: boolean; allowNudges: boolean }
  | { type: 'net/setPersonalMessage'; text: string } // <= 160
  | { type: 'net/sendDm'; to: string; text: string } // text <= MAX_RAW_TEXT_CHARS
  | { type: 'net/nudge'; to: string }
  | { type: 'net/search'; query: string }
  | { type: 'net/contactAdd'; handle: string }
  | { type: 'net/contactRespond'; handle: string; accept: boolean }
  | { type: 'net/contactRemove'; handle: string }
  | { type: 'net/block'; handle: string }
  | { type: 'net/unblock'; handle: string }
  | { type: 'settings/set'; key: 'sound' | 'notifyKiroFinished'; value: boolean }
  | { type: 'settings/setDemo'; value: DemoMode }
  | { type: 'openExternal'; target: 'homepage' | 'repository' };
import type {
  ChatMsg,
  CrewActivity,
  CrewBuddyView,
  HostToWebview,
  SetupState,
  StatusState,
  SummaryCard,
  UiSettings,
  UserPresence,
} from '@kiro-live-messenger/protocol';

export type Tab = 'crew' | 'contacts';
export type Surface = 'webview' | 'showcase';

export type ToastKind = 'signedIn' | 'online' | 'finished' | 'message' | 'request' | 'nudge' | 'info';
/** A classic slide-up system alert: `name` is bold, `text` is the line under it, `seed` picks the avatar. */
export interface Toast {
  id: number;
  kind: ToastKind;
  name: string;
  text: string;
  seed: string;
  /** Clicking the card opens this contact's chat or pending request. */
  open?: { handle: string; view: 'chat' | 'request' };
  at: number;
}
export type ToastInput = Omit<Toast, 'id' | 'at'>;
export interface Notice {
  text: string;
  level: 'info' | 'error';
  at: number;
}
export interface NetState {
  contacts: UserPresence[];
  directory: UserPresence[];
  requestsIn: string[];
  blocked: string[];
  dms: Record<string, ChatMsg[]>;
  unread: Record<string, number>;
  search: { query: string; results: UserPresence[] };
}
export interface UiState {
  ready: boolean;
  version: string;
  selfName: string;
  surface: Surface;
  settings: UiSettings;
  demoActive: boolean;
  setup: SetupState | null;
  crew: { buddies: CrewBuddyView[]; activity: CrewActivity };
  status: StatusState | null;
  net: NetState;
  /** `highlight` marks a pending request opened from an alert. */
  view: { tab: Tab; chat: string | null; highlight: string | null; menuOpen: boolean };
  summaries: SummaryCard[];
  toasts: Toast[];
  notice: Notice | null;
  finishedAt: number | null;
  nextId: number;
}

export type UiAction =
  | { type: 'tab'; tab: Tab }
  | { type: 'openChat'; chat: string | null }
  | { type: 'openContact'; handle: string; view: 'chat' | 'request' }
  | { type: 'menu'; open: boolean }
  | { type: 'dismissSummary'; index: number }
  | { type: 'dismissToast'; id: number }
  | { type: 'clearNotice' };

export type Action = { kind: 'host'; msg: HostToWebview; at: number } | { kind: 'ui'; ui: UiAction };

export const MAX_DM_MESSAGES = 100;
export const MAX_SUMMARIES = 5;
export const MAX_TOASTS = 3;

export function initialState(surface: Surface): UiState {
  return {
    ready: false,
    version: '',
    selfName: '',
    surface,
    settings: { sound: true, notifyKiroFinished: true, demoMode: 'auto' },
    demoActive: false,
    setup: null,
    crew: { buddies: [], activity: { anyRunning: false, runningCount: 0 } },
    status: null,
    net: {
      contacts: [],
      directory: [],
      requestsIn: [],
      blocked: [],
      dms: {},
      unread: {},
      search: { query: '', results: [] },
    },
    view: { tab: 'crew', chat: null, highlight: null, menuOpen: false },
    summaries: [],
    toasts: [],
    notice: null,
    finishedAt: null,
    nextId: 1,
  };
}

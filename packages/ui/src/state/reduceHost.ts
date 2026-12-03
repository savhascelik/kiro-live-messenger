import type { ChatMsg, HostToWebview, UserPresence } from '@kiro-live-messenger/protocol';
import { noticeText } from './notices';
import { reduceUi } from './reduceUi';
import { addToast, systemToast } from './toasts';
import { FOCUS_SHIELD_GRACE_MS, MAX_DM_MESSAGES, MAX_SUMMARIES } from './types';
import type { UiState } from './types';

function cap<T>(list: T[], max: number): T[] {
  return list.length > max ? list.slice(list.length - max) : list;
}

function patchUser(list: UserPresence[], user: UserPresence): UserPresence[] {
  return list.map((u) => (u.handle === user.handle ? user : u));
}

function withMessage(state: UiState, msg: ChatMsg, own: boolean): UiState {
  const net = state.net;
  const peer = own ? msg.to : msg.from;
  const dms = { ...net.dms, [peer]: cap([...(net.dms[peer] ?? []), msg], MAX_DM_MESSAGES) };
  const open = state.view.tab === 'contacts' && state.view.chat === peer;
  const unread = own || open ? net.unread : { ...net.unread, [peer]: (net.unread[peer] ?? 0) + 1 };
  return { ...state, net: { ...net, dms, unread } };
}

/** Leaving Demo Mode drops every trace of it: demo buddies, summaries, alerts and the finished banner. */
function demoMode(state: UiState, demoActive: boolean): UiState {
  const clearDir = state.status?.network.connection !== 'connected' && state.net.directory.length > 0;
  const net = clearDir ? { ...state.net, directory: [] } : state.net;
  if (!state.demoActive || demoActive) return { ...state, demoActive, net };
  return {
    ...state,
    demoActive,
    net,
    crew: { buddies: [], activity: { anyRunning: false, windowRunning: false, runningCount: 0 }, chats: {} },
    summaries: [],
    toasts: [],
    finishedAt: null,
  };
}

function reduceCrewEvent(state: UiState, event: Extract<HostToWebview, { type: 'crew/event' }>['event'], at: number): UiState {
  switch (event.kind) {
    case 'signedIn':
      return addToast(state, { kind: 'signedIn', name: event.displayName, text: 'has just signed in', seed: event.buddyId }, at);
    case 'taskStarted':
      return { ...state, finishedAt: null };
    case 'workflowActivity':
      return addToast(state, { kind: 'info', name: event.displayName, text: event.label, seed: event.buddyId }, at);
    case 'nudge':
      return addToast(state, { kind: 'nudge', name: event.displayName, text: 'sent you a nudge', seed: event.buddyId }, at);
    case 'summary':
      return { ...state, summaries: [event.summary, ...state.summaries].slice(0, MAX_SUMMARIES) };
    case 'allFinished':
      return addToast({ ...state, finishedAt: event.at }, { kind: 'finished', name: 'Kiro', text: 'has finished its work', seed: 'kiro' }, at);
  }
}

export function reduceHost(state: UiState, msg: HostToWebview, at: number): UiState {
  const toast = systemToast(state, msg);
  const next = applyHost(state, msg, at);
  return toast ? addToast(next, toast, at) : next;
}

function applyHost(state: UiState, msg: HostToWebview, at: number): UiState {
  const net = state.net;
  switch (msg.type) {
    case 'init':
      return demoMode({ ...state, ready: true, version: msg.version, selfName: msg.selfName, settings: msg.settings }, msg.demoActive);
    case 'setup':
      return { ...state, setup: msg.setup };
    case 'settings':
      return demoMode({ ...state, settings: msg.settings }, msg.demoActive);
    case 'crew/snapshot':
      return { ...state, crew: { ...state.crew, buddies: msg.buddies, activity: msg.activity } };
    case 'crew/event':
      return reduceCrewEvent(state, msg.event, at);
    case 'crew/promptMessage': {
      const entry = { from: msg.from, text: msg.text, role: msg.role, at: msg.at };
      const chats = { ...state.crew.chats, [msg.buddyId]: cap([...(state.crew.chats[msg.buddyId] ?? []), entry], MAX_DM_MESSAGES) };
      return { ...state, crew: { ...state.crew, chats } };
    }
    case 'status': {
      const wipe = !msg.status.network.enabled || msg.status.effective === 'offline' || msg.status.network.connection === 'disabled';
      const wasRunning = state.status?.windowRunning === true;
      const unlockGraceUntil = msg.status.windowRunning
        ? 0
        : wasRunning
          ? at + FOCUS_SHIELD_GRACE_MS
          : state.unlockGraceUntil;
      return {
        ...state,
        status: msg.status,
        unlockGraceUntil,
        net: wipe && net.directory.length > 0 ? { ...net, directory: [] } : net,
      };
    }
    case 'net/contacts':
      return { ...state, net: { ...net, contacts: msg.contacts, requestsIn: msg.requestsIn, blocked: msg.blocked } };
    case 'net/directory':
      return { ...state, net: { ...net, directory: msg.users } };
    case 'net/presence':
      return { ...state, net: { ...net, contacts: patchUser(net.contacts, msg.user), directory: patchUser(net.directory, msg.user) } };
    case 'net/message':
      return withMessage(state, msg.msg, msg.own);
    case 'net/nudge':
      return addToast(state, { kind: 'nudge', name: `@${msg.from}`, text: 'sent you a nudge', seed: msg.from, open: { handle: msg.from, view: 'chat' } }, at);
    case 'net/contactRequest':
      return net.requestsIn.includes(msg.from) ? state : { ...state, net: { ...net, requestsIn: [...net.requestsIn, msg.from] } };
    case 'ui/openContact':
      return reduceUi(state, { type: 'openContact', handle: msg.handle, view: msg.view });
    case 'ui/panelShown':
      return state;
    case 'net/searchResults':
      return { ...state, net: { ...net, search: { query: msg.query, results: msg.results } } };
    case 'net/notice':
      return { ...state, notice: { text: noticeText(msg.code, msg.retryAfterMs), level: msg.level, at } };
  }
}

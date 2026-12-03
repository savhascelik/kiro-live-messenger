import type { ChatMsg, HostToWebview, UserPresence } from '@kiro-live-messenger/protocol';
import { noticeText } from './notices';
import { addToast, systemToast } from './toasts';
import { MAX_DM_MESSAGES, MAX_LOBBY_MESSAGES, MAX_SUMMARIES } from './types';
import type { UiState } from './types';

function cap<T>(list: T[], max: number): T[] {
  return list.length > max ? list.slice(list.length - max) : list;
}

function patchUser(list: UserPresence[], user: UserPresence): UserPresence[] {
  return list.map((u) => (u.handle === user.handle ? user : u));
}

function withMessage(state: UiState, channel: 'lobby' | 'dm', msg: ChatMsg, own: boolean): UiState {
  const net = state.net;
  if (channel === 'lobby') {
    const messages = cap([...net.lobby.messages, msg], MAX_LOBBY_MESSAGES);
    const unread = own || state.view.tab === 'lounge' ? net.unread : { ...net.unread, lounge: (net.unread.lounge ?? 0) + 1 };
    return { ...state, net: { ...net, lobby: { ...net.lobby, messages }, unread } };
  }
  const peer = own ? msg.to : msg.from;
  if (peer === null) return state;
  const dms = { ...net.dms, [peer]: cap([...(net.dms[peer] ?? []), msg], MAX_DM_MESSAGES) };
  const open = state.view.chat === peer;
  const unread = own || open ? net.unread : { ...net.unread, [peer]: (net.unread[peer] ?? 0) + 1 };
  return { ...state, net: { ...net, dms, unread } };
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
      return { ...state, ready: true, version: msg.version, selfName: msg.selfName, settings: msg.settings, demoActive: msg.demoActive };
    case 'setup':
      return { ...state, setup: msg.setup };
    case 'settings':
      return { ...state, settings: msg.settings, demoActive: msg.demoActive };
    case 'crew/snapshot':
      return { ...state, crew: { buddies: msg.buddies, activity: msg.activity } };
    case 'crew/event':
      return reduceCrewEvent(state, msg.event, at);
    case 'status':
      return { ...state, status: msg.status };
    case 'net/contacts':
      return { ...state, net: { ...net, contacts: msg.contacts, requestsIn: msg.requestsIn, blocked: msg.blocked } };
    case 'net/presence':
      return {
        ...state,
        net: { ...net, contacts: patchUser(net.contacts, msg.user), lobby: { ...net.lobby, members: patchUser(net.lobby.members, msg.user) } },
      };
    case 'net/lobby':
      return { ...state, net: { ...net, lobby: { members: msg.members, messages: cap(msg.backlog, MAX_LOBBY_MESSAGES) } } };
    case 'net/lobbyMember': {
      const rest = net.lobby.members.filter((u) => u.handle !== msg.user.handle);
      const members = msg.joined ? [...rest, msg.user] : rest;
      return { ...state, net: { ...net, lobby: { ...net.lobby, members } } };
    }
    case 'net/message':
      return withMessage(state, msg.channel, msg.msg, msg.own);
    case 'net/nudge':
      return addToast(state, { kind: 'nudge', name: `@${msg.from}`, text: 'sent you a nudge', seed: msg.from }, at);
    case 'net/contactRequest':
      return net.requestsIn.includes(msg.from)
        ? state
        : addToast(
            { ...state, net: { ...net, requestsIn: [...net.requestsIn, msg.from] } },
            { kind: 'info', name: `@${msg.from}`, text: 'wants to add you', seed: msg.from },
            at,
          );
    case 'net/searchResults':
      return { ...state, net: { ...net, search: { query: msg.query, results: msg.results } } };
    case 'net/notice':
      return { ...state, notice: { text: noticeText(msg.code, msg.retryAfterMs), level: msg.level, at } };
  }
}

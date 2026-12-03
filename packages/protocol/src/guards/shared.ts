import { MAX_CHAT_CHARS, MAX_PERSONAL_MESSAGE_CHARS } from '../limits';
import { TOOL_CATEGORIES } from '../crew';
import type { CrewBuddyView, CrewUiEvent, SummaryCard, ToolCategory } from '../crew';
import type { ChatMsg, UserPresence } from '../relay';
import type { NetworkState, StatusState } from '../status';
import type { SetupState, UiSettings } from '../webview';
import { isArrayOf, isBool, isHandle, isInt, isMsgId, isNum, isObject, isOneOf, isStr } from './kit';

const PRESENCE = ['online', 'busy', 'offline'] as const;
const CONNECTION = ['disabled', 'connecting', 'connected', 'reconnecting', 'error'] as const;

export function isUserPresence(v: unknown): v is UserPresence {
  return (
    isObject(v) &&
    isHandle(v['handle']) &&
    isOneOf(v['status'], PRESENCE) &&
    isStr(v['pm'], 0, MAX_PERSONAL_MESSAGE_CHARS * 2) &&
    typeof v['guest'] === 'boolean' &&
    typeof v['allowNudges'] === 'boolean'
  );
}

export function isChatMsg(v: unknown): v is ChatMsg {
  return (
    isObject(v) &&
    isMsgId(v['id']) &&
    isHandle(v['from']) &&
    (v['to'] === null || isHandle(v['to'])) &&
    isStr(v['text'], 1, MAX_CHAT_CHARS * 4) &&
    isNum(v['at'])
  );
}

export function isCrewBuddyView(v: unknown): v is CrewBuddyView {
  return (
    isObject(v) &&
    isStr(v['id'], 1, 300) &&
    isOneOf(v['kind'], ['window', 'subagent'] as const) &&
    isStr(v['displayName'], 1, 80) &&
    isOneOf(v['status'], ['online', 'busy', 'away', 'offline'] as const) &&
    isStr(v['personalMessage'], 0, 120) &&
    isBool(v['typing']) &&
    isBool(v['running']) &&
    isBool(v['isSelf']) &&
    (v['workflowId'] === null || isStr(v['workflowId'], 1, 60)) &&
    isStr(v['avatarSeed'], 0, 300) &&
    isNum(v['lastEventAt'])
  );
}

function isToolCounts(v: unknown): v is Record<ToolCategory, number> {
  return isObject(v) && TOOL_CATEGORIES.every((c) => isInt(v[c], 0, 1_000_000));
}

export function isSummaryCard(v: unknown): v is SummaryCard {
  if (!isObject(v)) return false;
  const tests = v['tests'];
  return (
    isStr(v['buddyId'], 1, 300) &&
    isStr(v['displayName'], 1, 80) &&
    isNum(v['startedAt']) &&
    isNum(v['endedAt']) &&
    isToolCounts(v['toolCounts']) &&
    isInt(v['toolTotal'], 0, 10_000_000) &&
    isArrayOf(v['files'], (f): f is string => isStr(f, 1, 260), 8) &&
    isInt(v['moreFiles'], 0, 1_000_000) &&
    isObject(tests) &&
    isInt(tests['pass'], 0, 1_000_000) &&
    isInt(tests['fail'], 0, 1_000_000)
  );
}

export function isCrewUiEvent(v: unknown): v is CrewUiEvent {
  if (!isObject(v)) return false;
  switch (v['kind']) {
    case 'signedIn':
    case 'taskStarted':
      return isStr(v['buddyId'], 1, 300) && isStr(v['displayName'], 1, 80);
    case 'workflowActivity':
      return isStr(v['buddyId'], 1, 300) && isStr(v['displayName'], 1, 80) && isStr(v['label'], 0, 80);
    case 'nudge':
      return isStr(v['buddyId'], 1, 300) && isStr(v['displayName'], 1, 80) && v['reason'] === 'testFailed';
    case 'summary':
      return isSummaryCard(v['summary']);
    case 'allFinished':
      return isNum(v['at']);
    default:
      return false;
  }
}

function isNetworkState(v: unknown): v is NetworkState {
  return (
    isObject(v) &&
    isBool(v['enabled']) &&
    isOneOf(v['connection'], CONNECTION) &&
    (v['handle'] === null || isHandle(v['handle'])) &&
    isBool(v['guest']) &&
    isBool(v['searchable']) &&
    isBool(v['allowNudges']) &&
    isStr(v['personalMessage'], 0, MAX_PERSONAL_MESSAGE_CHARS * 2) &&
    (v['lastError'] === null || isStr(v['lastError'], 1, 40))
  );
}

export function isStatusState(v: unknown): v is StatusState {
  return (
    isObject(v) &&
    isOneOf(v['mode'], ['auto', 'online', 'busy', 'offline'] as const) &&
    isOneOf(v['effective'], ['online', 'busy', 'offline'] as const) &&
    isBool(v['anyRunning']) &&
    isNetworkState(v['network'])
  );
}

export function isSetupState(v: unknown): v is SetupState {
  if (!isObject(v)) return false;
  const p = v['paths'];
  return (
    isBool(v['trusted']) &&
    (v['nodeVersion'] === null || isStr(v['nodeVersion'], 1, 40)) &&
    (v['nodeOk'] === null || isBool(v['nodeOk'])) &&
    isOneOf(v['install'], ['missing', 'current', 'outdated'] as const) &&
    isObject(p) &&
    isStr(p['hookFile'], 1, 1000) &&
    isStr(p['recorder'], 1, 1000) &&
    isStr(p['streamDir'], 1, 1000) &&
    isBool(v['working'])
  );
}

export function isUiSettings(v: unknown): v is UiSettings {
  return (
    isObject(v) &&
    isBool(v['sound']) &&
    isBool(v['notifyKiroFinished']) &&
    isOneOf(v['demoMode'], ['auto', 'on', 'off'] as const)
  );
}
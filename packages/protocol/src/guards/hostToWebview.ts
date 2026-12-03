import type { HostToWebview } from '../webview';
import {
  isChatMsg,
  isCrewBuddyView,
  isCrewUiEvent,
  isSetupState,
  isStatusState,
  isUiSettings,
  isUserPresence,
} from './shared';
import { isArrayOf, isBool, isHandle, isObject, isOneOf, isStr } from './kit';

const isPresenceList = (v: unknown, max: number) => isArrayOf(v, isUserPresence, max);
const isHandleList = (v: unknown) => isArrayOf(v, isHandle, 200);

export function isHostToWebview(value: unknown): value is HostToWebview {
  try {
    if (!isObject(value)) return false;
    const v = value;
    switch (v['type']) {
      case 'init':
        return (
          isStr(v['version'], 1, 40) &&
          isStr(v['selfName'], 1, 80) &&
          isUiSettings(v['settings']) &&
          isBool(v['demoActive'])
        );
      case 'setup':
        return isSetupState(v['setup']);
      case 'settings':
        return isUiSettings(v['settings']) && isBool(v['demoActive']);
      case 'crew/snapshot': {
        const a = v['activity'];
        return (
          isArrayOf(v['buddies'], isCrewBuddyView, 50) &&
          isObject(a) &&
          isBool(a['anyRunning']) &&
          typeof a['runningCount'] === 'number' &&
          Number.isInteger(a['runningCount']) &&
          a['runningCount'] >= 0
        );
      }
      case 'crew/event':
        return isCrewUiEvent(v['event']);
      case 'status':
        return isStatusState(v['status']);
      case 'net/contacts':
        return isPresenceList(v['contacts'], 200) && isHandleList(v['requestsIn']) && isHandleList(v['blocked']);
      case 'net/presence':
        return isUserPresence(v['user']);
      case 'net/lobby':
        return isPresenceList(v['members'], 500) && isArrayOf(v['backlog'], isChatMsg, 30);
      case 'net/lobbyMember':
        return isUserPresence(v['user']) && isBool(v['joined']);
      case 'net/message':
        return isOneOf(v['channel'], ['lobby', 'dm'] as const) && isChatMsg(v['msg']) && isBool(v['own']);
      case 'net/nudge':
      case 'net/contactRequest':
        return isHandle(v['from']);
      case 'net/searchResults':
        return isStr(v['query'], 0, 40) && isPresenceList(v['results'], 20);
      case 'net/notice':
        return (
          isOneOf(v['level'], ['info', 'error'] as const) &&
          isStr(v['code'], 1, 40) &&
          (v['retryAfterMs'] === null || (typeof v['retryAfterMs'] === 'number' && v['retryAfterMs'] >= 0))
        );
      default:
        return false;
    }
  } catch {
    return false;
  }
}
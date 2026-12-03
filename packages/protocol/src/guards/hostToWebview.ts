import { MAX_DIRECTORY_USERS } from '../limits';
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
          isBool(a['windowRunning']) &&
          typeof a['runningCount'] === 'number' &&
          Number.isInteger(a['runningCount']) &&
          a['runningCount'] >= 0
        );
      }
      case 'crew/event':
        return isCrewUiEvent(v['event']);
      case 'crew/promptMessage':
        return (
          isStr(v['buddyId'], 1, 300) &&
          isStr(v['from'], 1, 80) &&
          isStr(v['text'], 1, 8000) &&
          isOneOf(v['role'], ['user', 'assistant', 'system'] as const) &&
          typeof v['at'] === 'number' &&
          Number.isFinite(v['at'])
        );
      case 'status':
        return isStatusState(v['status']);
      case 'net/contacts':
        return isPresenceList(v['contacts'], 200) && isHandleList(v['requestsIn']) && isHandleList(v['blocked']);
      case 'net/directory':
        return isPresenceList(v['users'], MAX_DIRECTORY_USERS);
      case 'net/presence':
        return isUserPresence(v['user']);
      case 'net/message':
        return isChatMsg(v['msg']) && isBool(v['own']);
      case 'ui/openContact':
        return isHandle(v['handle']) && isOneOf(v['view'], ['chat', 'request'] as const);
      case 'ui/panelShown':
        return true;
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
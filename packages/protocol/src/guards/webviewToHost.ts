import { MAX_RAW_TEXT_CHARS } from '../limits';
import type { WebviewToHost } from '../webview';
import { isBool, isHandle, isObject, isOneOf, isStr } from './kit';

const MODES = ['auto', 'online', 'busy', 'offline'] as const;
const DEMO = ['auto', 'on', 'off'] as const;
const SIMPLE = new Set([
  'ready',
  'net/optIn',
  'crew/simulatePrompt',
  'setup/install',
  'setup/remove',
  'setup/update',
  'openSettings',
]);
const HANDLE_ONLY = new Set(['net/contactAdd', 'net/contactRemove', 'net/block', 'net/unblock']);

export function isWebviewToHost(value: unknown): value is WebviewToHost {
  try {
    if (!isObject(value)) return false;
    const v = value;
    const type = v['type'];
    if (typeof type !== 'string') return false;
    if (SIMPLE.has(type)) return true;
    if (HANDLE_ONLY.has(type)) return isHandle(v['handle']);
    switch (type) {
      case 'status/setMode':
        return isOneOf(v['mode'], MODES);
      case 'net/claimHandle':
        return isStr(v['handle'], 1, 32);
      case 'net/signIn':
        return isStr(v['handle'], 1, 32) && isBool(v['searchable']) && isBool(v['allowNudges']);
      case 'crew/sendPrompt':
        return isStr(v['targetBuddyId'], 1, 300) && isStr(v['text'], 1, 1000) && isOneOf(v['mode'], ['chat', 'cli'] as const);
      case 'net/setPrefs':
        return isBool(v['searchable']) && isBool(v['allowNudges']);
      case 'net/setPersonalMessage':
        return isStr(v['text'], 0, 160);
      case 'net/sendDm':
        return isHandle(v['to']) && isStr(v['text'], 1, MAX_RAW_TEXT_CHARS);
      case 'net/nudge':
        return isHandle(v['to']);
      case 'net/search':
        return isStr(v['query'], 0, 40);
      case 'net/contactRespond':
        return isHandle(v['handle']) && isBool(v['accept']);
      case 'settings/set':
        return isOneOf(v['key'], ['sound', 'notifyKiroFinished'] as const) && isBool(v['value']);
      case 'settings/setDemo':
        return isOneOf(v['value'], DEMO);
      case 'openExternal':
        return isOneOf(v['target'], ['homepage', 'repository'] as const);
      default:
        return false;
    }
  } catch {
    return false;
  }
}
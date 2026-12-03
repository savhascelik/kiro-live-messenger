import { validateServerUrl } from '@kiro-live-messenger/net-client';
import { RELAY_URL, sanitizePersonalMessage } from '@kiro-live-messenger/protocol';
import type { DemoMode, StatusMode } from '@kiro-live-messenger/protocol';

export const SECTION = 'kiroLiveMessenger';

export const SETTING = {
  mode: 'status.mode',
  personalMessage: 'status.personalMessage',
  networkEnabled: 'network.enabled',
  serverUrl: 'network.serverUrl',
  searchable: 'network.searchable',
  allowNudges: 'network.allowNudges',
  sound: 'sound.enabled',
  notifyKiroFinished: 'notifications.kiroFinished',
  demoMode: 'demoMode',
} as const;

export interface Settings {
  mode: StatusMode;
  personalMessage: string;
  network: { enabled: boolean; serverUrl: string; searchable: boolean; allowNudges: boolean };
  sound: boolean;
  notifyKiroFinished: boolean;
  demoMode: DemoMode;
  invalidServerUrl: boolean;
}

export type SettingGetter = (key: string) => unknown;
export type SettingWriter = (key: string, value: unknown) => PromiseLike<void>;

const MODES: readonly StatusMode[] = ['auto', 'online', 'busy', 'offline'];
const DEMOS: readonly DemoMode[] = ['auto', 'on', 'off'];

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

function flag(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

/** Reads every setting and falls back to the default for any invalid value. */
export function readSettings(get: SettingGetter): Settings {
  const rawUrl = get(SETTING.serverUrl);
  const checked = typeof rawUrl === 'string' ? validateServerUrl(rawUrl) : { ok: false as const };
  const rawPm = get(SETTING.personalMessage);
  const cleanPm = typeof rawPm === 'string' ? sanitizePersonalMessage(rawPm) : null;
  return {
    mode: pick(get(SETTING.mode), MODES, 'auto'),
    personalMessage: cleanPm?.ok ? cleanPm.text : '',
    network: {
      enabled: flag(get(SETTING.networkEnabled), false),
      serverUrl: checked.ok ? checked.url : RELAY_URL,
      searchable: flag(get(SETTING.searchable), false),
      allowNudges: flag(get(SETTING.allowNudges), false),
    },
    sound: flag(get(SETTING.sound), true),
    notifyKiroFinished: flag(get(SETTING.notifyKiroFinished), true),
    demoMode: pick(get(SETTING.demoMode), DEMOS, 'auto'),
    invalidServerUrl: rawUrl !== undefined && !checked.ok,
  };
}

export function writeMode(write: SettingWriter, mode: StatusMode): PromiseLike<void> {
  return write(SETTING.mode, mode);
}

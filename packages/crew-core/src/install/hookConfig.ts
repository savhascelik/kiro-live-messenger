import { HOOK_TRIGGERS } from '@kiro-live-messenger/protocol';
import type { HookTrigger } from '@kiro-live-messenger/protocol';

export const HOOK_FILE_NAME = 'kiro-live-messenger.json';

export function hookCommand(recorderPath: string, trigger: HookTrigger): string {
  return `node "${recorderPath.replace(/\\/g, '/')}" ${trigger}`;
}

export function buildHookConfig(recorderPath: string): string {
  const hooks = HOOK_TRIGGERS.map((trigger) => ({
    name: `Kiro Live Messenger: ${trigger}`,
    description: 'Records this event for Kiro Live Messenger. Prints nothing, always exits 0.',
    trigger,
    timeout: 15,
    action: { type: 'command', command: hookCommand(recorderPath, trigger) },
  }));
  return JSON.stringify({ version: 'v1', hooks }, null, 2) + '\n';
}

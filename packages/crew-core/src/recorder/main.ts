import os from 'node:os';
import { HOOK_TRIGGERS } from '@kiro-live-messenger/protocol';
import type { HookTrigger } from '@kiro-live-messenger/protocol';
import { appendRecord, buildRecord } from './record';
import { readStdin } from './stdin';

async function main(): Promise<void> {
  if (process.env['KIRO_LIVE_MESSENGER_RECORDER_OFF'] === '1' || process.env['KIRO_LIVE_MESSENGER_INTERNAL'] === '1') return;
  const at = Date.now();
  const trigger = HOOK_TRIGGERS.find((t) => t === process.argv[2]) as HookTrigger | undefined;
  if (!trigger) return;
  const raw = await readStdin(3000);
  if (raw === null) return;
  const payload: unknown = JSON.parse(raw);
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) return;
  const record = buildRecord(trigger, payload as Record<string, unknown>, at, {
    KIRO_SESSION_ID: process.env['KIRO_SESSION_ID'],
  });
  if (record) appendRecord(os.homedir(), record);
}

main()
  .catch(() => {})
  .finally(() => process.exit(0));

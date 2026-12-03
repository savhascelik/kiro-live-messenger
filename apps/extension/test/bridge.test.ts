import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HostToWebview } from '@kiro-live-messenger/protocol';
import { PanelBridge } from '../src/panel/bridge';
import { silentLog } from './helpers';

const buddy = (msg: string) => ({
  id: 'window:a', kind: 'window' as const, displayName: 'Kiro @ a', status: 'online' as const, personalMessage: msg,
  typing: false, running: false, isSelf: true, workflowId: null, avatarSeed: 'a', lastEventAt: 1,
});
const snapshot = (msg: string): HostToWebview => ({
  type: 'crew/snapshot', buddies: [buddy(msg)], activity: { anyRunning: false, windowRunning: false, runningCount: 0 },
});
const notice: HostToWebview = { type: 'net/notice', level: 'info', code: 'delivered', retryAfterMs: null };

function make() {
  const sent: HostToWebview[] = [];
  const warn = vi.fn();
  const bridge = new PanelBridge({
    log: { ...silentLog, warn },
    now: () => Date.now(),
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    clearTimeout: (h) => clearTimeout(h as NodeJS.Timeout),
  });
  bridge.attach({ post: (m) => void sent.push(m) });
  return { bridge, sent, warn };
}

describe('PanelBridge', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('queues events until ready, then replays state in order', () => {
    const { bridge, sent } = make();
    bridge.post({ type: 'status', status: { mode: 'auto', effective: 'busy', anyRunning: false, windowRunning: false, network: {
      enabled: false, connection: 'disabled', handle: null, searchable: false, allowNudges: false,
      personalMessage: '', lastError: null } } });
    bridge.post(notice);
    bridge.post(snapshot('a'));
    expect(sent).toEqual([]);
    bridge.markReady();
    expect(sent.map((m) => m.type)).toEqual(['status', 'crew/snapshot', 'net/notice']);
  });

  it('drops invalid messages and logs only the type', () => {
    const { bridge, sent, warn } = make();
    bridge.markReady();
    bridge.post({ type: 'bogus', secret: 'x' } as unknown as HostToWebview);
    expect(sent).toEqual([]);
    expect(warn).toHaveBeenCalledWith('bridge_drop', { type: 'bogus' });
  });

  it('caps the queue at 200, dropping the oldest', () => {
    const { bridge, sent } = make();
    for (let i = 0; i < 205; i++) bridge.post({ type: 'net/nudge', from: `u${String(i).padStart(3, '0')}` });
    bridge.markReady();
    expect(sent).toHaveLength(200);
    expect(sent[0]).toEqual({ type: 'net/nudge', from: 'u005' });
  });

  it('throttles snapshots to one per 250 ms and skips identical ones', () => {
    const { bridge, sent } = make();
    bridge.markReady();
    bridge.post(snapshot('a'));
    bridge.post(snapshot('a'));
    bridge.post(snapshot('b'));
    bridge.post(snapshot('c'));
    expect(sent).toHaveLength(1);
    vi.advanceTimersByTime(250);
    expect(sent).toHaveLength(2);
    expect((sent[1] as { buddies: { personalMessage: string }[] }).buddies[0]?.personalMessage).toBe('c');
    bridge.post(snapshot('c'));
    vi.advanceTimersByTime(1000);
    expect(sent).toHaveLength(2);
  });

  it('waits for a new ready after attach', () => {
    const { bridge, sent } = make();
    bridge.markReady();
    bridge.attach({ post: (m) => void sent.push(m) });
    bridge.post(notice);
    expect(sent).toEqual([]);
    bridge.markReady();
    expect(sent).toEqual([notice]);
  });
});
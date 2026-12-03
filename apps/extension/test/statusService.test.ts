import { describe, expect, it, vi } from 'vitest';
import type { StatusMode } from '@kiro-live-messenger/protocol';
import { FINISHED_MESSAGE, StatusService } from '../src/status/statusService';

const network = {
  enabled: false, connection: 'disabled' as const, handle: null, searchable: false,
  allowNudges: false, personalMessage: '', lastError: null,
};

function make(mode: StatusMode, over: { focused?: boolean; notify?: boolean } = {}) {
  let now = 0;
  const bar = { text: '', tooltip: '', show: vi.fn() };
  const posts: { type: string }[] = [];
  const showInfo = vi.fn(async () => 'Open Messenger');
  const openPanel = vi.fn();
  const onEffective = vi.fn();
  const svc = new StatusService({
    now: () => now, mode, bar, network: () => network, isFocused: () => over.focused ?? true,
    notifyEnabled: () => over.notify ?? true, post: (m) => void posts.push(m), showInfo, openPanel,
    writeMode: async () => undefined, onEffective,
  });
  return { svc, bar, posts, showInfo, openPanel, onEffective, advance: (ms: number) => void (now += ms) };
}

const running = { anyRunning: true, windowRunning: true, runningCount: 1 };
const idle = { anyRunning: false, windowRunning: false, runningCount: 0 };

describe('StatusService', () => {
  it('shows Busy at rest and Available while Kiro works in auto mode', () => {
    const { svc, bar, onEffective } = make('auto');
    expect(bar.text).toBe('$(circle-slash) Busy');
    svc.update(running);
    expect(svc.getEffective()).toBe('online');
    expect(bar.text).toBe('$(pass-filled) Available');
    expect(onEffective).toHaveBeenCalledWith('online');
  });

  it('notifies on allFinished in auto mode when focused', async () => {
    const { svc, showInfo, openPanel, posts, advance } = make('auto');
    svc.update(running);
    svc.update(idle);
    advance(3500);
    svc.tick();
    expect(showInfo).toHaveBeenCalledWith(FINISHED_MESSAGE, 'Open Messenger');
    await Promise.resolve();
    await Promise.resolve();
    expect(openPanel).toHaveBeenCalled();
    expect(posts.some((m) => m.type === 'crew/event')).toBe(true);
    expect(svc.getEffective()).toBe('busy');
  });

  it('does not notify in busy mode, when disabled, or when unfocused and idle here', () => {
    for (const [mode, over] of [['busy', {}], ['auto', { notify: false }], ['auto', { focused: false }]] as const) {
      const { svc, showInfo, posts, advance } = make(mode, over);
      svc.update(running);
      svc.update(idle);
      advance(3500);
      svc.tick();
      expect(showInfo).not.toHaveBeenCalled();
      expect(posts.some((m) => m.type === 'crew/event')).toBe(true);
    }
  });

  it('notifies an unfocused window that ran a prompt itself', () => {
    const { svc, showInfo, advance } = make('auto', { focused: false });
    svc.noteSelfRunning();
    svc.update(running);
    svc.update(idle);
    advance(3500);
    svc.tick();
    expect(showInfo).toHaveBeenCalledTimes(1);
  });

  it('renders manual modes and unread count', () => {
    const { svc, bar } = make('auto');
    svc.applyMode('offline');
    expect(bar.text).toBe('$(eye-closed) Appear Offline');
    svc.applyMode('online');
    svc.setUnread(3);
    expect(bar.text).toBe('$(pass-filled) Available $(comment) 3');
    expect(bar.tooltip).toContain('Online');
    expect(svc.state()).toMatchObject({ mode: 'online', effective: 'online', windowRunning: false });
  });

  it('publishes status immediately when windowRunning flips even if anyRunning stays true', () => {
    const { svc, posts } = make('auto');
    svc.update({ anyRunning: true, windowRunning: false, runningCount: 1 });
    posts.length = 0;
    svc.update({ anyRunning: true, windowRunning: true, runningCount: 2 });
    expect(posts).toContainEqual(expect.objectContaining({ type: 'status', status: expect.objectContaining({ windowRunning: true }) }));
  });
});
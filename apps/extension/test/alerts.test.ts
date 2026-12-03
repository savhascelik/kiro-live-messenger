import { describe, expect, it, vi } from 'vitest';
import type { HostToWebview, ServerFrame } from '@kiro-live-messenger/protocol';
import { NetAlerts } from '../src/net/alerts';

const flush = () => new Promise((r) => setTimeout(r, 0));
function make(o: { visible?: boolean; focused?: boolean; nudges?: boolean; pick?: string } = {}) {
  const posts: HostToWebview[] = [];
  const showInfo = vi.fn(async (_m: string, action: string) => (o.pick === undefined ? action : o.pick));
  const focusPanel = vi.fn(async () => undefined);
  const alerts = new NetAlerts({
    panelVisible: () => o.visible ?? false,
    windowFocused: () => o.focused ?? true,
    allowNudges: () => o.nudges ?? true,
    showInfo,
    focusPanel,
    post: (m) => void posts.push(m),
    setTimeout: (fn) => fn(),
  });
  return { alerts, posts, showInfo, focusPanel };
}
const dm = (from: string, text = 'hi there'): ServerFrame => ({ t: 'dm_msg', msg: { id: 'm1', from, to: 'neo', text, at: 1 } });
const nudgeMsg: HostToWebview = { type: 'net/nudge', from: 'trin' };

describe('NetAlerts', () => {
  it('raises an IDE notification for a message while the panel is hidden and opens that chat', async () => {
    const m = make();
    expect(m.alerts.onFrame(dm('trin'), 'neo', [])).toBe(false);
    await flush();
    expect(m.showInfo).toHaveBeenCalledWith('@trin: hi there', 'Open Chat');
    expect(m.focusPanel).toHaveBeenCalled();
    expect(m.posts).toEqual([{ type: 'ui/openContact', handle: 'trin', view: 'chat' }]);
  });

  it('also alerts when the window is not focused, and cuts long previews', async () => {
    const m = make({ visible: true, focused: false, pick: 'dismissed' });
    m.alerts.onFrame(dm('trin', 'x'.repeat(100)), 'neo', []);
    await flush();
    expect(m.showInfo.mock.calls[0]?.[0]).toHaveLength('@trin: '.length + 60);
    expect(m.posts).toEqual([]);
  });

  it('stays quiet for own messages and while the panel is in view', async () => {
    const m = make({ visible: true, focused: true });
    m.alerts.onFrame(dm('trin'), 'neo', []);
    m.alerts.onFrame(dm('neo'), 'neo', []);
    await flush();
    expect(m.showInfo).not.toHaveBeenCalled();
  });

  it('offers to view a contact request', async () => {
    const m = make();
    m.alerts.onFrame({ t: 'contact_request', from: 'smith' }, 'neo', []);
    await flush();
    expect(m.showInfo).toHaveBeenCalledWith('@smith wants to add you as a contact.', 'View Request');
    expect(m.posts).toEqual([{ type: 'ui/openContact', handle: 'smith', view: 'request' }]);
  });

  it('reveals the hidden panel for a nudge and delivers it afterwards', async () => {
    const m = make();
    expect(m.alerts.onFrame({ t: 'nudge_in', from: 'trin' }, 'neo', [nudgeMsg])).toBe(true);
    await flush();
    expect(m.focusPanel).toHaveBeenCalled();
    expect(m.posts).toEqual([nudgeMsg]);
  });

  it('does not reveal the panel when nudges are off or the panel is visible', () => {
    expect(make({ nudges: false }).alerts.onFrame({ t: 'nudge_in', from: 'trin' }, 'neo', [nudgeMsg])).toBe(false);
    expect(make({ visible: true }).alerts.onFrame({ t: 'nudge_in', from: 'trin' }, 'neo', [nudgeMsg])).toBe(false);
  });
});

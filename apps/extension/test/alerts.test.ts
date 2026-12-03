import { describe, expect, it, vi } from 'vitest';
import type { HostToWebview, ServerFrame } from '@kiro-live-messenger/protocol';
import { NetAlerts } from '../src/net/alerts';

const flush = () => new Promise((r) => setTimeout(r, 0));

function make(o: { visible?: boolean; focused?: boolean; leader?: boolean; nudges?: boolean; pick?: string } = {}) {
  const posts: HostToWebview[] = [];
  const delays: number[] = [];
  const showInfo = vi.fn(async (_m: string, action: string) => (o.pick === undefined ? action : o.pick));
  const focusPanel = vi.fn(async () => undefined);
  const alerts = new NetAlerts({
    panelVisible: () => o.visible ?? false,
    windowFocused: () => o.focused ?? true,
    isLeader: () => o.leader ?? true,
    allowNudges: () => o.nudges ?? true,
    showInfo,
    focusPanel,
    post: (m) => void posts.push(m),
    setTimeout: (fn, ms) => {
      delays.push(ms);
      fn();
    },
  });
  return { alerts, posts, delays, showInfo, focusPanel };
}

const dm = (from: string, text = 'hi there'): ServerFrame => ({ t: 'dm_msg', msg: { id: 'm1', from, to: 'neo', text, at: 1 } });
const dmWebview: HostToWebview = { type: 'net/message', own: false, msg: { id: 'm1', from: 'trin', to: 'neo', text: 'hi there', at: 1 } };
const reqWebview: HostToWebview = { type: 'net/contactRequest', from: 'smith' };
const nudgeMsg: HostToWebview = { type: 'net/nudge', from: 'trin' };

describe('NetAlerts', () => {
  it('auto-reveals the Luna panel without a grey IDE toast when focused in Kiro and panel is hidden', async () => {
    const m = make({ visible: false, focused: true, leader: true });
    expect(m.alerts.onFrame(dm('trin'), 'neo', [dmWebview])).toBe(true);
    await flush();
    expect(m.showInfo).not.toHaveBeenCalled();
    expect(m.focusPanel).toHaveBeenCalledTimes(1);
    expect(m.delays).toEqual([220]);
    expect(m.posts).toEqual([dmWebview]);

    const r = make({ visible: false, focused: true, leader: true });
    expect(r.alerts.onFrame({ t: 'contact_request', from: 'smith' }, 'neo', [reqWebview])).toBe(true);
    await flush();
    expect(r.showInfo).not.toHaveBeenCalled();
    expect(r.focusPanel).toHaveBeenCalledTimes(1);
    expect(r.posts).toEqual([reqWebview]);
  });

  it('shows at most ONE IDE notification from the leader window when unfocused, and opens that contact', async () => {
    const m = make({ visible: false, focused: false, leader: true });
    expect(m.alerts.onFrame(dm('trin'), 'neo', [dmWebview])).toBe(false);
    await flush();
    expect(m.showInfo).toHaveBeenCalledWith('@trin: hi there', 'Open Chat');
    expect(m.focusPanel).toHaveBeenCalled();
    expect(m.posts).toEqual([{ type: 'ui/openContact', handle: 'trin', view: 'chat' }]);
  });

  it('deduplicates rapid background messages into a single active showInfo popup and truncates previews', async () => {
    let resolveInfo!: (pick: string | undefined) => void;
    const showInfo = vi.fn(() => new Promise<string | undefined>((r) => { resolveInfo = r; }));
    const posts: HostToWebview[] = [];
    const alerts = new NetAlerts({
      panelVisible: () => true,
      windowFocused: () => false,
      isLeader: () => true,
      allowNudges: () => true,
      showInfo,
      focusPanel: async () => undefined,
      post: (m) => void posts.push(m),
      setTimeout: (fn) => fn(),
    });
    alerts.onFrame(dm('trin', 'x'.repeat(100)), 'neo', []);
    alerts.onFrame(dm('smith', 'second message'), 'neo', []);
    expect(showInfo).toHaveBeenCalledTimes(1);
    expect((showInfo.mock.calls[0] as unknown[] | undefined)?.[0]).toHaveLength('@trin: '.length + 60);
    resolveInfo('Open Chat');
    await flush();
    expect(posts).toEqual([{ type: 'ui/openContact', handle: 'smith', view: 'chat' }]);
  });

  it('offers to view a contact request when unfocused', async () => {
    const m = make({ visible: false, focused: false, leader: true });
    m.alerts.onFrame({ t: 'contact_request', from: 'smith' }, 'neo', []);
    await flush();
    expect(m.showInfo).toHaveBeenCalledWith('@smith wants to add you as a contact.', 'View Request');
    expect(m.posts).toEqual([{ type: 'ui/openContact', handle: 'smith', view: 'request' }]);
  });

  it('keeps non-leader secondary Kiro windows 100% quiet', async () => {
    const bg = make({ visible: false, focused: false, leader: false });
    expect(bg.alerts.onFrame(dm('trin'), 'neo', [dmWebview])).toBe(false);
    expect(bg.alerts.onFrame({ t: 'contact_request', from: 'smith' }, 'neo', [reqWebview])).toBe(false);
    expect(bg.alerts.onFrame({ t: 'nudge_in', from: 'trin' }, 'neo', [nudgeMsg])).toBe(false);
    await flush();
    expect(bg.showInfo).not.toHaveBeenCalled();
    expect(bg.focusPanel).not.toHaveBeenCalled();
  });

  it('stays quiet for own messages and while focused with the panel in view', async () => {
    const m = make({ visible: true, focused: true });
    m.alerts.onFrame(dm('trin'), 'neo', []);
    m.alerts.onFrame(dm('neo'), 'neo', []);
    await flush();
    expect(m.showInfo).not.toHaveBeenCalled();
    expect(m.focusPanel).not.toHaveBeenCalled();
  });

  it('reveals the hidden panel on the leader window for a nudge (focused or unfocused) and delivers it after ~220ms', async () => {
    for (const focused of [true, false]) {
      const m = make({ visible: false, focused, leader: true });
      expect(m.alerts.onFrame({ t: 'nudge_in', from: 'trin' }, 'neo', [nudgeMsg])).toBe(true);
      await flush();
      expect(m.focusPanel).toHaveBeenCalled();
      expect(m.delays).toEqual([220]);
      expect(m.posts).toEqual([nudgeMsg]);
    }
  });

  it('does not reveal the panel when nudges are off or the panel is visible', () => {
    expect(make({ nudges: false }).alerts.onFrame({ t: 'nudge_in', from: 'trin' }, 'neo', [nudgeMsg])).toBe(false);
    expect(make({ visible: true }).alerts.onFrame({ t: 'nudge_in', from: 'trin' }, 'neo', [nudgeMsg])).toBe(false);
  });
});

import { describe, expect, it, vi } from 'vitest';
import { isWebviewToHost } from '@kiro-live-messenger/protocol';
import type { WebviewToHost } from '@kiro-live-messenger/protocol';
import { routeWebviewMessage } from '../src/panel/router';
import type { Handlers } from '../src/panel/router';

function spies() {
  const fns = () => ({
    install: vi.fn(), update: vi.fn(), remove: vi.fn(), setMode: vi.fn(), sendPrompt: vi.fn(), optIn: vi.fn(), signIn: vi.fn(),
    claimHandle: vi.fn(), setPrefs: vi.fn(), setPersonalMessage: vi.fn(),
    sendDm: vi.fn(), nudge: vi.fn(), search: vi.fn(), contactAdd: vi.fn(), contactRespond: vi.fn(),
    contactRemove: vi.fn(), block: vi.fn(), unblock: vi.fn(), set: vi.fn(), setDemo: vi.fn(),
    openSettings: vi.fn(), openExternal: vi.fn(),
  });
  const f = fns();
  const handlers: Handlers = {
    setup: { install: f.install, update: f.update, remove: f.remove },
    status: { setMode: f.setMode },
    crew: { sendPrompt: f.sendPrompt },
    net: {
      optIn: f.optIn, signIn: f.signIn, claimHandle: f.claimHandle,
      setPrefs: f.setPrefs, setPersonalMessage: f.setPersonalMessage, sendDm: f.sendDm,
      nudge: f.nudge, search: f.search, contactAdd: f.contactAdd, contactRespond: f.contactRespond,
      contactRemove: f.contactRemove, block: f.block, unblock: f.unblock,
    },
    settings: { set: f.set, setDemo: f.setDemo },
    openSettings: f.openSettings,
    openExternal: f.openExternal,
  };
  return { f, handlers };
}

const cases: [WebviewToHost, string, unknown[]][] = [
  [{ type: 'setup/install' }, 'install', []],
  [{ type: 'setup/update' }, 'update', []],
  [{ type: 'setup/remove' }, 'remove', []],
  [{ type: 'status/setMode', mode: 'busy' }, 'setMode', ['busy']],
  [{ type: 'crew/sendPrompt', targetBuddyId: 'window:e:/repo', text: 'run test', mode: 'chat' }, 'sendPrompt', ['window:e:/repo', 'run test', 'chat']],
  [{ type: 'net/optIn' }, 'optIn', []],
  [{ type: 'net/signIn', handle: '@neo', searchable: true, allowNudges: true }, 'signIn', ['@neo', true, true]],
  [{ type: 'net/claimHandle', handle: 'neo' }, 'claimHandle', ['neo']],
  [{ type: 'net/setPrefs', searchable: true, allowNudges: false }, 'setPrefs', [true, false]],
  [{ type: 'net/setPersonalMessage', text: 'hi' }, 'setPersonalMessage', ['hi']],
  [{ type: 'net/sendDm', to: 'neo', text: 'yo' }, 'sendDm', ['neo', 'yo']],
  [{ type: 'net/nudge', to: 'neo' }, 'nudge', ['neo']],
  [{ type: 'net/search', query: 'ne' }, 'search', ['ne']],
  [{ type: 'net/contactAdd', handle: 'neo' }, 'contactAdd', ['neo']],
  [{ type: 'net/contactRespond', handle: 'neo', accept: true }, 'contactRespond', ['neo', true]],
  [{ type: 'net/contactRemove', handle: 'neo' }, 'contactRemove', ['neo']],
  [{ type: 'net/block', handle: 'neo' }, 'block', ['neo']],
  [{ type: 'net/unblock', handle: 'neo' }, 'unblock', ['neo']],
  [{ type: 'settings/set', key: 'sound', value: false }, 'set', ['sound', false]],
  [{ type: 'settings/setDemo', value: 'on' }, 'setDemo', ['on']],
  [{ type: 'openSettings' }, 'openSettings', []],
  [{ type: 'openExternal', target: 'homepage' }, 'openExternal', ['homepage']],
];

describe('routeWebviewMessage', () => {
  it.each(cases)('routes %j', (msg, name, args) => {
    const { f, handlers } = spies();
    expect(isWebviewToHost(msg)).toBe(true);
    routeWebviewMessage(msg, handlers);
    const called = Object.entries(f).filter(([, fn]) => fn.mock.calls.length > 0);
    expect(called.map(([k]) => k)).toEqual([name]);
    expect(f[name as keyof typeof f]).toHaveBeenCalledWith(...args);
  });

  it('ignores ready and invalid messages never pass the guard', () => {
    const { f, handlers } = spies();
    routeWebviewMessage({ type: 'ready' }, handlers);
    expect(Object.values(f).every((fn) => fn.mock.calls.length === 0)).toBe(true);
    for (const bad of [null, 'x', { type: 'nope' }, { type: 'status/setMode', mode: 'x' }, { type: 'net/sendLobby' }]) {
      expect(isWebviewToHost(bad)).toBe(false);
    }
  });
});
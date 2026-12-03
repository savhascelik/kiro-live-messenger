import { describe, expect, it, vi } from 'vitest';
import type { HostToWebview } from '@kiro-live-messenger/protocol';
import { createWebviewPort } from '../src/webview/webviewPort';
import type { MessageTarget } from '../src/webview/vscodePort';
import { buddy } from './helpers';

function setup() {
  let now = 0;
  const tasks: { at: number; fn: () => void; dead: boolean }[] = [];
  const timers = {
    schedule(fn: () => void, ms: number) {
      const t = { at: now + ms, fn, dead: false };
      tasks.push(t);
      return () => void (t.dead = true);
    },
    now: () => now,
  };
  const advance = (ms: number): void => {
    const end = now + ms;
    for (;;) {
      const next = tasks.filter((t) => !t.dead && t.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      next.dead = true;
      now = next.at;
      next.fn();
    }
    now = end;
  };
  let handler: ((e: { data: unknown }) => void) | null = null;
  const target: MessageTarget = {
    addEventListener: (_t, l) => void (handler = l),
    removeEventListener: () => void (handler = null),
  };
  const api = { postMessage: vi.fn() };
  const port = createWebviewPort(api, target, timers);
  const got: HostToWebview[] = [];
  port.subscribe((m) => got.push(m));
  return { api, got, advance, send: (data: unknown) => handler?.({ data }) };
}

const init = (demoActive: boolean): HostToWebview => ({
  type: 'init', version: '1.0.0', selfName: 'app', settings: { sound: true, notifyKiroFinished: true, demoMode: 'auto' }, demoActive,
});
const hostSnapshot: HostToWebview = { type: 'crew/snapshot', buddies: [buddy({ id: 'host-real' })], activity: { anyRunning: false, windowRunning: false, runningCount: 0 } };
const crewIds = (got: HostToWebview[]): string[] => got.flatMap((m) => (m.type === 'crew/snapshot' ? m.buddies.map((b) => b.id) : []));

describe('createWebviewPort', () => {
  it('delivers the demo crew to the app and drops host crew while demo is active', () => {
    const { got, send, advance, api } = setup();
    send(init(true));
    send(hostSnapshot);
    advance(10000);
    const ids = crewIds(got);
    expect(ids).toContain('window:c:/demo/api-server');
    expect(ids).not.toContain('host-real');
    expect(api.postMessage).not.toHaveBeenCalled();
  });

  it('passes host crew through when demo is inactive', () => {
    const { got, send, advance } = setup();
    send(init(false));
    send(hostSnapshot);
    advance(10000);
    expect(crewIds(got)).toEqual(['host-real']);
  });
});

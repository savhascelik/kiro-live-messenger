import { describe, expect, it, vi } from 'vitest';
import { createVsCodePort } from '../src/webview/vscodePort';
import type { MessageTarget } from '../src/webview/vscodePort';
import { buddy } from './helpers';

function setup() {
  let handler: ((e: { data: unknown }) => void) | null = null;
  const target: MessageTarget = {
    addEventListener: (_t, l) => void (handler = l),
    removeEventListener: () => void (handler = null),
  };
  const api = { postMessage: vi.fn() };
  return { port: createVsCodePort(api, target), api, send: (data: unknown) => handler?.({ data }), has: () => handler !== null };
}

describe('createVsCodePort', () => {
  it('drops invalid incoming messages and delivers valid ones', () => {
    const { port, send } = setup();
    const got = vi.fn();
    port.subscribe(got);
    send({ type: 'crew/snapshot', buddies: 'x' });
    send('nonsense');
    expect(got).not.toHaveBeenCalled();
    const valid = { type: 'crew/snapshot', buddies: [buddy()], activity: { anyRunning: false, windowRunning: false, runningCount: 0 } };
    send(valid);
    expect(got).toHaveBeenCalledWith(valid);
  });

  it('posts only valid outgoing messages', () => {
    const { port, api } = setup();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    port.post({ type: 'ready' });
    port.post({ type: 'net/sendDm', to: 'bob', text: 5 } as never);
    expect(api.postMessage).toHaveBeenCalledTimes(1);
    expect(api.postMessage).toHaveBeenCalledWith({ type: 'ready' });
    warn.mockRestore();
  });

  it('unsubscribes', () => {
    const { port, has } = setup();
    const off = port.subscribe(() => undefined);
    expect(has()).toBe(true);
    off();
    expect(has()).toBe(false);
  });
});

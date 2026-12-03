import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HostToWebview } from '@kiro-live-messenger/protocol';
import { MessengerApp } from '../src/app/MessengerApp';
import { SIGN_IN_MS } from '../src/app/useSignIn';
import type { Surface } from '../src/state/types';
import { fakePort, status } from './helpers';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
let host: HTMLElement | null = null;
beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  vi.useRealTimers();
});
function mount(surface: Surface = 'webview') {
  const port = fakePort();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root?.render(<MessengerApp port={port} surface={surface} />));
  const h = host;
  const emit = (m: HostToWebview): void => act(() => port.emit(m));
  const q = (sel: string) => h.querySelector<HTMLElement>(sel);
  const advance = (ms: number): void => act(() => void vi.advanceTimersByTime(ms));
  return { port, h, emit, q, advance };
}
const init = (demoActive: boolean): HostToWebview => ({
  type: 'init', version: '1', selfName: 'app', settings: { sound: false, notifyKiroFinished: true, demoMode: 'auto' }, demoActive,
});

describe('sign-in screen', () => {
  it('plays on open, hides after the animation, and can be skipped or replayed', () => {
    const { q, advance } = mount();
    expect(q('.klm-signin')?.textContent).toContain('Signing in');
    expect(q('.klm-twins')).not.toBeNull();
    advance(SIGN_IN_MS + 10);
    expect(q('.klm-signin')).toBeNull();
    act(() => q('.klm-replay')?.click());
    expect(q('.klm-signin')).not.toBeNull();
    act(() => q('.klm-signin button')?.click());
    expect(q('.klm-signin')).toBeNull();
  });

  it('replays when the status leaves Appear Offline or when ui/panelShown arrives', () => {
    const { q, emit, advance } = mount();
    advance(SIGN_IN_MS + 10);
    emit({ type: 'status', status: { ...status({ enabled: false, handle: null, connection: 'disabled' }), effective: 'offline' } });
    expect(q('.klm-signin')).toBeNull();
    emit({ type: 'status', status: { ...status({ enabled: false, handle: null, connection: 'disabled' }), effective: 'busy' } });
    expect(q('.klm-signin')).not.toBeNull();
    advance(SIGN_IN_MS + 10);
    expect(q('.klm-signin')).toBeNull();
    emit({ type: 'ui/panelShown' });
    expect(q('.klm-signin')).not.toBeNull();
  });
});

describe('status strip', () => {
  it('shows the status and switches between Demo and Live Hook', () => {
    const { q, emit, port } = mount();
    emit(init(true));
    emit({ type: 'status', status: status() });
    const strip = q('.klm-strip');
    expect(strip?.textContent).toContain('Online (Auto)');
    act(() => q('.klm-strip-mode')?.click());
    expect(port.posted).toContainEqual({ type: 'settings/setDemo', value: 'off' });
    emit({ type: 'settings', settings: { sound: false, notifyKiroFinished: true, demoMode: 'off' }, demoActive: false });
    expect(q('.klm-strip-mode')?.textContent).toBe('Live Hook');
  });

  it('also switches on the showcase, where live is labelled Live', () => {
    const { q, emit, port } = mount('showcase');
    emit(init(true));
    act(() => q('.klm-strip-mode')?.click());
    expect(port.posted).toContainEqual({ type: 'settings/setDemo', value: 'off' });
    emit({ type: 'settings', settings: { sound: false, notifyKiroFinished: true, demoMode: 'off' }, demoActive: false });
    expect(q('.klm-strip-mode')?.textContent).toBe('Live');
  });
});

describe('slide-up alerts', () => {
  it('renders a titled card with an avatar and slides away on its own', () => {
    const { q, h, emit, advance } = mount();
    emit(init(false));
    const card = q('.klm-toast');
    expect(card?.querySelector('.klm-toast-title')?.textContent).toContain('Kiro Live Messenger');
    expect(card?.querySelector('.klm-toast-frame svg')).not.toBeNull();
    expect(card?.textContent).toContain('Kiro @ apphas just signed in');
    advance(4300);
    expect(q('.klm-toast')?.className).toContain('is-leaving');
    advance(300);
    expect(h.querySelectorAll('.klm-toast')).toHaveLength(0);
  });
});

import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HostToWebview } from '@kiro-live-messenger/protocol';
import { MessengerApp } from '../src/app/MessengerApp';
import { FOCUS_SHIELD_GRACE_MS } from '../src/state/types';
import { buddy, fakePort, status, user } from './helpers';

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

function mountApp() {
  const port = fakePort();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root?.render(<MessengerApp port={port} surface="webview" />));
  const h = host;
  const emit = (m: HostToWebview): void => act(() => port.emit(m));
  const advance = (ms: number): void => act(() => void vi.advanceTimersByTime(ms));
  return { port, h, emit, advance };
}

function typeText(el: HTMLTextAreaElement, value: string): void {
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(el, value);
  act(() => void el.dispatchEvent(new Event('input', { bubbles: true })));
}

const btn = (h: HTMLElement, text: string): HTMLButtonElement =>
  [...h.querySelectorAll('button')].find((b) => b.textContent?.includes(text)) as HTMLButtonElement;

describe('CrewChatView local prompt dispatch', () => {
  it('opens from clicking a window buddy, sends chat & CLI prompts, renders replies and returns via Back', () => {
    const { port, h, emit } = mountApp();
    emit({
      type: 'crew/snapshot',
      buddies: [buddy({ id: 'window:e:/beta', displayName: 'Kiro @ beta', isSelf: false })],
      activity: { anyRunning: false, windowRunning: false, runningCount: 0 },
    });
    const row = h.querySelector('.klm-buddy.is-clickable') as HTMLElement;
    expect(row).not.toBeNull();
    act(() => row.click());
    expect(h.querySelector('.klm-chat-head')?.textContent).toContain('Kiro @ beta');

    const area = h.querySelector('textarea[aria-label="Crew prompt"]') as HTMLTextAreaElement;
    typeText(area, 'Refactor router module');
    act(() => btn(h, 'Send to Kiro Window').click());
    expect(port.posted).toContainEqual({
      type: 'crew/sendPrompt',
      targetBuddyId: 'window:e:/beta',
      text: 'Refactor router module',
      mode: 'chat',
    });

    typeText(area, 'Summarize changes');
    act(() => btn(h, 'Ask Kiro CLI').click());
    expect(port.posted).toContainEqual({
      type: 'crew/sendPrompt',
      targetBuddyId: 'window:e:/beta',
      text: 'Summarize changes',
      mode: 'cli',
    });

    emit({
      type: 'crew/promptMessage',
      buddyId: 'window:e:/beta',
      from: 'Kiro @ beta',
      text: 'Router split into 3 clean modules.',
      role: 'assistant',
      at: 50,
    });
    expect(h.textContent).toContain('Router split into 3 clean modules.');

    act(() => btn(h, 'Back').click());
    expect(h.textContent).toContain('Kiro Windows (1)');
  });
});

describe('Per-Window Prompt-Unlock Focus Shield', () => {
  it('keeps chat unlocked while windowRunning and for 6s grace after stop, preserves draft on lock, and offers Always Online escape hatch', () => {
    const { port, h, emit, advance } = mountApp();
    emit({ type: 'status', status: status({}, 'auto', true) });
    emit({ type: 'net/contacts', contacts: [user('bob')], requestsIn: [], blocked: [] });
    act(() => btn(h, 'Contacts').click());
    act(() => (h.querySelector('.klm-contact-main') as HTMLButtonElement).click());

    const area = () => h.querySelector('textarea[aria-label="Message"]') as HTMLTextAreaElement;
    typeText(area(), 'Finishing this thought');
    expect(btn(h, 'Send').disabled).toBe(false);
    expect(btn(h, 'Nudge').disabled).toBe(false);
    expect(h.querySelector('.klm-auto-shield')).toBeNull();

    // Kiro finishes in this window -> 6,000 ms grace window keeps Send & Nudge unlocked!
    emit({ type: 'status', status: status({}, 'auto', false) });
    advance(FOCUS_SHIELD_GRACE_MS - 200);
    expect(btn(h, 'Send').disabled).toBe(false);
    expect(h.querySelector('.klm-auto-shield')).toBeNull();

    // After 6,000 ms grace expires -> Focus Shield locks Send & Nudge WITHOUT clearing draft!
    advance(300);
    expect(btn(h, 'Send').disabled).toBe(true);
    expect(btn(h, 'Nudge').disabled).toBe(true);
    expect(area().value).toBe('Finishing this thought');
    expect(h.textContent).toContain(
      'Kiro finished in this window — time to review your code! Send a prompt in this workspace to unlock chat & nudges.',
    );

    // Clicking the judge escape hatch switches status to Always Online and unlocks immediately!
    act(() => btn(h, 'Need to reply urgently? Switch status to Always Online').click());
    expect(port.posted).toContainEqual({ type: 'status/setMode', mode: 'online' });
    emit({ type: 'status', status: status({}, 'online', false) });
    expect(h.querySelector('.klm-auto-shield')).toBeNull();
    expect(btn(h, 'Send').disabled).toBe(false);
    expect(area().value).toBe('Finishing this thought');
  });
});

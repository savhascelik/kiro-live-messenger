import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import type { HostToWebview, WebviewToHost } from '@kiro-live-messenger/protocol';
import { ShowcasePage } from '../src/page/ShowcasePage';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('ShowcasePage', () => {
  it('renders the hero, the simulated IDE with the messenger, and posts opt-in from the call to action', () => {
    const posted: WebviewToHost[] = [];
    const listeners = new Set<(m: HostToWebview) => void>();
    const port = {
      post: (m: WebviewToHost) => void posted.push(m),
      subscribe: (l: (m: HostToWebview) => void) => (listeners.add(l), () => void listeners.delete(l)),
    };
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    act(() => root.render(<ShowcasePage port={port} />));
    expect(host.textContent).toContain('Kiro Live Messenger');
    expect(host.querySelector('.sc-ide')).not.toBeNull();
    expect(host.querySelector('.klm-root')).not.toBeNull();
    expect(posted).toContainEqual({ type: 'ready' });
    const cta = [...host.querySelectorAll('button')].find((b) => b.textContent === 'Go live and claim a @handle');
    act(() => cta?.click());
    expect(posted).toContainEqual({ type: 'net/optIn' });
    const simBtn = [...host.querySelectorAll('button')].find((b) => b.textContent?.includes('Run Prompt in Kiro (20s)'));
    expect(simBtn).toBeTruthy();
    act(() => simBtn?.click());
    expect(posted).toContainEqual({ type: 'crew/simulatePrompt' });
    expect([...host.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toContain('https://github.com/savhascelik/kiro-live-messenger');
    act(() => root.unmount());
  });
});

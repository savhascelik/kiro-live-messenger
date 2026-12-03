import { act } from 'react';
import type { ReactElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HostToWebview, SetupState } from '@kiro-live-messenger/protocol';
import { MessengerApp } from '../src/app/MessengerApp';
import { AppContext } from '../src/app/context';
import { CrewList } from '../src/components/crew/CrewList';
import { Composer } from '../src/components/net/Composer';
import { StatusMenu } from '../src/components/status/StatusMenu';
import { SetupCard } from '../src/components/setup/SetupCard';
import { initialState } from '../src/state/types';
import type { UiState } from '../src/state/types';
import { buddy, fakePort, status } from './helpers';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
});

function mount(el: ReactElement): HTMLElement {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root?.render(el));
  return host;
}

function type(el: HTMLTextAreaElement | HTMLInputElement, value: string): void {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(el, value);
  act(() => void el.dispatchEvent(new Event('input', { bubbles: true })));
}

const button = (h: HTMLElement, text: string): HTMLButtonElement =>
  [...h.querySelectorAll('button')].find((b) => b.textContent?.includes(text)) as HTMLButtonElement;

describe('Composer', () => {
  it('shows the counter and disables Send above 280 characters', () => {
    const onSend = vi.fn();
    const h = mount(<Composer onSend={onSend} />);
    const area = h.querySelector('textarea') as HTMLTextAreaElement;
    type(area, "a ".repeat(139) + 'ab');
    expect(h.textContent).toContain('280/280');
    expect(button(h, 'Send').disabled).toBe(false);
    type(area, "a ".repeat(140) + 'abc');
    expect(button(h, 'Send').disabled).toBe(true);
    expect(h.textContent).toContain('too long');
    type(area, 'hello');
    act(() => button(h, 'Send').click());
    expect(onSend).toHaveBeenCalledWith('hello');
  });

  it('blocks code-like text', () => {
    const h = mount(<Composer onSend={vi.fn()} />);
    type(h.querySelector('textarea') as HTMLTextAreaElement, '```const a = 1;```');
    expect(button(h, 'Send').disabled).toBe(true);
  });
});

describe('StatusMenu', () => {
  it('lists the four modes and selects Busy', () => {
    const onSelect = vi.fn();
    const h = mount(<StatusMenu status={status({}, 'auto')} open onToggle={() => undefined} onSelect={onSelect} />);
    const labels = [...h.querySelectorAll('[role="menuitemradio"]')].map((n) => n.textContent);
    expect(labels).toEqual(['Auto: Open While Kiro Works', 'Online', 'Busy', 'Appear Offline']);
    expect(h.textContent).toContain('(focus shield)');
    act(() => button(h, 'Busy').click());
    expect(onSelect).toHaveBeenCalledWith('busy');
  });
});

describe('CrewList', () => {
  it('groups windows and subagents and shows typing', () => {
    const h = mount(
      <CrewList
        buddies={[
          buddy({ id: 'w', displayName: 'Kiro @ app', typing: true }),
          buddy({ id: 's', kind: 'subagent', displayName: 'Crew wf_1 \u00b7 sess_1' }),
        ]}
      />,
    );
    expect(h.textContent).toContain('Kiro Windows (1)');
    expect(h.textContent).toContain('Crew & Workflows (1)');
    expect(h.textContent).toContain('typing');
  });
});

function withState(state: UiState, el: ReactElement, post = vi.fn()): HTMLElement {
  return mount(<AppContext.Provider value={{ state, post, dispatch: vi.fn() }}>{el}</AppContext.Provider>);
}

describe('SetupCard', () => {
  const setup: SetupState = {
    trusted: true,
    nodeVersion: '24.0.0',
    nodeOk: true,
    install: 'missing',
    paths: { hookFile: 'H', recorder: 'R', streamDir: 'S' },
    working: false,
  };
  it('offers install and posts setup/install', () => {
    const post = vi.fn();
    const h = withState({ ...initialState('webview'), setup }, <SetupCard />, post);
    expect(h.textContent).toContain('Hook: H');
    act(() => button(h, 'Install hook').click());
    expect(post).toHaveBeenCalledWith({ type: 'setup/install' });
  });
  it('hides when current or on the showcase', () => {
    expect(withState({ ...initialState('webview'), setup: { ...setup, install: 'current' } }, <SetupCard />).textContent).toBe('');
    expect(withState({ ...initialState('showcase'), setup }, <SetupCard />).textContent).toBe('');
  });
});

describe('MessengerApp', () => {
  it('posts ready once and signs in with one step via SignInCard', () => {
    const port = fakePort();
    const h = mount(<MessengerApp port={port} surface="webview" />);
    expect(port.posted).toEqual([{ type: 'ready' }]);
    const send = (m: HostToWebview): void => act(() => port.emit(m));
    send({ type: 'status', status: { ...status({ enabled: false, handle: 'saved_me', connection: 'disabled' }), effective: 'busy' } });
    act(() => button(h, 'Contacts').click());
    expect(h.textContent).toContain('Sign in to Kiro Live Messenger');
    const input = h.querySelector('input[aria-label="Handle"]') as HTMLInputElement;
    expect(input.value).toBe('saved_me');
    const boxes = [...h.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
    expect(boxes.map((b) => b.checked)).toEqual([false, true]);
    type(input, '@Neo_01');
    act(() => boxes[0]?.click());
    act(() => button(h, 'Sign In').click());
    expect(port.posted).toContainEqual({ type: 'net/signIn', handle: 'neo_01', searchable: true, allowNudges: true });
  });

  it('defaults Online Developers visibility on in showcase SignInCard and renders live Online Developers directory', () => {
    const scPort = fakePort();
    const sc = mount(<MessengerApp port={scPort} surface="showcase" />);
    act(() => button(sc, 'Contacts').click());
    const scBoxes = [...sc.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
    expect(scBoxes.map((b) => b.checked)).toEqual([true, true]);
    act(() => root?.unmount());

    const port = fakePort();
    const h = mount(<MessengerApp port={port} surface="webview" />);
    act(() => port.emit({ type: 'status', status: status() }));
    act(() => port.emit({ type: 'net/directory', users: [{ handle: 'trin', status: 'online', pm: 'building', allowNudges: true }] }));
    act(() => button(h, 'Contacts').click());
    expect(h.textContent).toContain('Online Developers (1)');
    expect(h.textContent).toContain('@trin');
    expect(h.textContent).toContain('building');
    act(() => button(h, '+ Add').click());
    expect(port.posted).toContainEqual({ type: 'net/contactAdd', handle: 'trin' });
    expect(button(h, 'Requested').disabled).toBe(true);
  });

  it('has only Crew and Contacts tabs and opens a chat from a clicked alert', () => {
    const port = fakePort();
    const h = mount(<MessengerApp port={port} surface="webview" />);
    const tabs = [...h.querySelectorAll('[role="tab"]')].map((b) => b.textContent);
    expect(tabs).toEqual(['Crew', 'Contacts']);
    act(() => port.emit({ type: 'status', status: status() }));
    act(() => port.emit({ type: 'net/contacts', contacts: [], requestsIn: ['amy'], blocked: [] }));
    act(() => port.emit({ type: 'net/message', own: false, msg: { id: 'm1', from: 'bob', to: 'me', text: 'ping', at: 1 } }));
    expect(h.querySelector('.klm-tab .klm-badge')?.textContent).toBe('2');
    const card = [...h.querySelectorAll<HTMLElement>('.klm-toast-body.is-link')].find((el) => el.textContent?.includes('@bob'));
    act(() => card?.click());
    expect(h.querySelector('.klm-chat-head')?.textContent).toContain('@bob');
    expect(h.textContent).toContain('ping');
  });

  it('shows the demo ribbon and the finished banner', () => {
    const port = fakePort();
    const h = mount(<MessengerApp port={port} surface="webview" />);
    act(() => port.emit({ type: 'init', version: '1', selfName: 'a', settings: { sound: false, notifyKiroFinished: true, demoMode: 'on' }, demoActive: true }));
    act(() => port.emit({ type: 'status', status: status() }));
    act(() => port.emit({ type: 'crew/event', event: { kind: 'allFinished', at: 1 } }));
    expect(h.textContent).toContain('Demo');
    expect(h.textContent).toContain('Kiro finished. Focus shield is back on.');
  });

  it('shakes the panel on a nudge', () => {
    const port = fakePort();
    const h = mount(<MessengerApp port={port} surface="webview" />);
    act(() => port.emit({ type: 'net/nudge', from: 'bob' }));
    expect(h.querySelector('.klm-root')?.className).toMatch(/klm-(shake|flash)/);
  });
});

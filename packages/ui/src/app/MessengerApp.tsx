import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';
import type { WebviewToHost } from '@kiro-live-messenger/protocol';
import { DemoRibbon } from '../components/chrome/DemoRibbon';
import { ErrorBoundary } from '../components/chrome/ErrorBoundary';
import { NoticeBar } from '../components/chrome/NoticeBar';
import { SigningIn } from '../components/chrome/SigningIn';
import { StatusStrip } from '../components/chrome/StatusStrip';
import { Tabs } from '../components/chrome/Tabs';
import { Toasts } from '../components/chrome/Toasts';
import { Window } from '../components/chrome/Window';
import { SelfHeader } from '../components/status/SelfHeader';
import type { HostPort } from '../port';
import { effectsFor } from '../state/effects';
import { reducer } from '../state/reducer';
import { initialState } from '../state/types';
import type { Surface, UiAction } from '../state/types';
import '../styles/base.css';
import '../styles/luna.css';
import '../styles/list.css';
import '../styles/chat.css';
import '../styles/cards.css';
import '../styles/effects.css';
import '../styles/alerts.css';
import { AppContext } from './context';
import type { AppCtx } from './context';
import { ContactsTab, CrewTab } from './Tabs';
import { useEffectsRunner } from './useEffectsRunner';
import { useSignIn } from './useSignIn';

export function MessengerApp({ port, surface }: { port: HostPort; surface: Surface }) {
  const [state, send] = useReducer(reducer, surface, initialState);
  const stateRef = useRef(state);
  stateRef.current = state;
  const root = useRef<HTMLDivElement | null>(null);
  const runner = useEffectsRunner(root, state.settings.sound);
  const signIn = useSignIn(state.status?.effective, state.status?.network.connection);
  const playSignIn = signIn.play;

  useEffect(() => {
    const unsubscribe = port.subscribe((msg) => {
      const now = Date.now();
      if (msg.type === 'ui/panelShown') playSignIn();
      runner.run(effectsFor(msg, stateRef.current, runner.lastShakeAt(), now));
      send({ kind: 'host', msg, at: now });
    });
    port.post({ type: 'ready' });
    return unsubscribe;
  }, [port, runner, playSignIn]);

  const post = useCallback((msg: WebviewToHost) => port.post(msg), [port]);
  const dispatch = useCallback((ui: UiAction) => send({ kind: 'ui', ui }), []);
  const ctx = useMemo<AppCtx>(() => ({ state, post, dispatch }), [state, post, dispatch]);
  const tab = state.view.tab;

  return (
    <AppContext.Provider value={ctx}>
      <div ref={root} className="klm-root" data-surface={surface}>
        <Window onReplay={signIn.play}>
          {state.demoActive ? <DemoRibbon /> : null}
          <SelfHeader />
          <Tabs />
          <NoticeBar />
          <div className="klm-content">
            <ErrorBoundary key={tab}>{tab === 'crew' ? <CrewTab /> : <ContactsTab />}</ErrorBoundary>
          </div>
          <StatusStrip />
          {signIn.active ? <SigningIn name={state.status?.network.handle ? `@${state.status.network.handle}` : state.selfName || 'Kiro'} onSkip={signIn.skip} /> : null}
          <Toasts />
        </Window>
      </div>
    </AppContext.Provider>
  );
}

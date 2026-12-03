import { useCallback, useEffect, useRef, useState } from 'react';
import type { EffectiveStatus, NetworkState } from '@kiro-live-messenger/protocol';

export const SIGN_IN_MS = 1300;

/** True when the status change should replay the sign-in screen: leaving offline, or the relay connecting. */
export function signInTriggered(
  prev: { effective: EffectiveStatus; connection: NetworkState['connection'] } | null,
  next: { effective: EffectiveStatus; connection: NetworkState['connection'] } | null,
): boolean {
  if (!prev || !next) return false;
  if (prev.effective === 'offline' && next.effective !== 'offline') return true;
  return prev.connection !== 'connected' && next.connection === 'connected';
}

export interface SignIn {
  active: boolean;
  play(): void;
  skip(): void;
}

/** Shows the sign-in screen on first open and whenever `signInTriggered` fires. */
export function useSignIn(effective: EffectiveStatus | undefined, connection: NetworkState['connection'] | undefined): SignIn {
  const [active, setActive] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prev = useRef<{ effective: EffectiveStatus; connection: NetworkState['connection'] } | null>(null);
  const stop = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  }, []);
  const play = useCallback(() => {
    stop();
    setActive(true);
    timer.current = setTimeout(() => setActive(false), SIGN_IN_MS);
  }, [stop]);
  const skip = useCallback(() => {
    stop();
    setActive(false);
  }, [stop]);
  useEffect(() => {
    play();
    return stop;
  }, [play, stop]);
  useEffect(() => {
    const next = effective && connection ? { effective, connection } : null;
    if (signInTriggered(prev.current, next)) play();
    prev.current = next;
  }, [effective, connection, play]);
  return { active, play, skip };
}

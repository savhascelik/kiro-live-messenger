import { useEffect, useMemo, useRef } from 'react';
import type { RefObject } from 'react';
import { browserAudioContext, createSoundEngine } from '../audio/engine';
import type { Effect } from '../state/effects';

const SHAKE_MS = 600;

export interface EffectsRunner {
  run(effects: Effect[]): void;
  lastShakeAt(): number;
}

/** Executes sounds and the panel shake. Audio unlocks on the first pointer or key event. */
export function useEffectsRunner(root: RefObject<HTMLElement | null>, soundOn: boolean): EffectsRunner {
  const lastShake = useRef(Number.NEGATIVE_INFINITY);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const engine = useMemo(() => createSoundEngine({ createContext: browserAudioContext }), []);

  useEffect(() => engine.setEnabled(soundOn), [engine, soundOn]);
  useEffect(() => {
    const unlock = (): void => engine.unlock();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      if (timer.current !== null) clearTimeout(timer.current);
    };
  }, [engine]);

  return useMemo<EffectsRunner>(
    () => ({
      lastShakeAt: () => lastShake.current,
      run(effects) {
        for (const effect of effects) {
          if ('sound' in effect) {
            engine.play(effect.sound);
            continue;
          }
          const el = root.current;
          if (!el) continue;
          lastShake.current = Date.now();
          const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
          const cls = reduced ? 'klm-flash' : 'klm-shake';
          el.classList.add(cls);
          if (timer.current !== null) clearTimeout(timer.current);
          timer.current = setTimeout(() => el.classList.remove('klm-shake', 'klm-flash'), SHAKE_MS);
        }
      },
    }),
    [engine, root],
  );
}

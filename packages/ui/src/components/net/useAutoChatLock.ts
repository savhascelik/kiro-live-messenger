import { useEffect, useState } from 'react';
import type { StatusState } from '@kiro-live-messenger/protocol';

/**
 * Returns `true` when 1:1 chat & nudges are locked by the Per-Window Focus Shield:
 * `status.mode === 'auto'`, `!status.windowRunning`, and the 6,000 ms grace window has expired.
 */
export function useAutoChatLock(status: StatusState | null, unlockGraceUntil: number): boolean {
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!status || status.mode !== 'auto' || status.windowRunning) return undefined;
    const wait = unlockGraceUntil - Date.now();
    if (wait <= 0) return undefined;
    const timer = setTimeout(() => setTick((n) => n + 1), wait + 5);
    return () => clearTimeout(timer);
  }, [status, unlockGraceUntil]);

  if (!status || status.mode !== 'auto' || status.windowRunning) return false;
  return Date.now() >= unlockGraceUntil;
}

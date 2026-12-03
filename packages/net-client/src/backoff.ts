/** Reconnect delay: 1 s doubling up to 60 s, scaled by jitter in [0.5, 1). */
export function backoffDelay(attempt: number, random: () => number): number {
  const base = Math.min(60000, 1000 * 2 ** Math.max(0, attempt));
  return Math.round(base * (0.5 + random() / 2));
}
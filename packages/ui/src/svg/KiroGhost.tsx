import { useId } from 'react';

/** Ghost outline in a 32x32 box, shared with the sign-in twins. */
export const GHOST_PATH = 'M6 28 V14 a10 10 0 0 1 20 0 V28 l-3.3 -3 l-3.3 3 l-3.4 -3 l-3.3 3 l-3.4 -3 Z';

/** Our own glowing ghost mascot. */
export function KiroGhost({ size = 18 }: { size?: number }) {
  const id = useId();
  return (
    <svg className="klm-ghost" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <defs>
        <radialGradient id={`${id}-b`} cx="40%" cy="30%" r="80%">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#b9a2ff" />
        </radialGradient>
        <filter id={`${id}-f`} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="1.6" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <path
        d="M6 28 V14 a10 10 0 0 1 20 0 V28 l-3.3 -3 l-3.3 3 l-3.4 -3 l-3.3 3 l-3.4 -3 Z"
        fill={`url(#${id}-b)`}
        stroke="#6a4fd6"
        strokeWidth="1.2"
        filter={`url(#${id}-f)`}
      />
      <ellipse cx="12.5" cy="14" rx="1.9" ry="2.6" fill="#16324f" />
      <ellipse cx="19.5" cy="14" rx="1.9" ry="2.6" fill="#16324f" />
    </svg>
  );
}

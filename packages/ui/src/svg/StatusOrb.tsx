import { useId } from 'react';
import { ORB_COLORS } from './palette';
import type { OrbStatus } from './palette';

export function StatusOrb({ status, size = 14 }: { status: OrbStatus; size?: number }) {
  const id = useId();
  const color = ORB_COLORS[status];
  return (
    <svg className="klm-orb" width={size} height={size} viewBox="0 0 16 16" role="img" aria-label={status}>
      <defs>
        <radialGradient id={`${id}-g`} cx="35%" cy="30%" r="75%">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.9" />
          <stop offset="0.35" stopColor={color} />
          <stop offset="1" stopColor={color} stopOpacity="0.75" />
        </radialGradient>
      </defs>
      <circle cx="8" cy="8" r="7" fill={`url(#${id}-g)`} stroke="#00000033" strokeWidth="1" />
      <ellipse cx="6" cy="4.8" rx="3" ry="1.8" fill="#ffffff" opacity="0.55" />
    </svg>
  );
}

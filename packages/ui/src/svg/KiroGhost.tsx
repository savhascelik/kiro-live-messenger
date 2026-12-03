import { useId } from 'react';

export interface AeroTone {
  hi: string;
  mid: string;
  deep: string;
  rim: string;
}

export const AERO_TONES: Record<'emerald' | 'azure', AeroTone> = {
  emerald: { hi: '#e8fff1', mid: '#29c968', deep: '#0b6b34', rim: '#84f7b2' },
  azure: { hi: '#e6f4ff', mid: '#2b8bf3', deep: '#0c49a1', rim: '#88c9ff' },
};

/** Sculpted 3D bell/pawn skirt with soft rounded ghost scallops at the base (32x32 viewBox). */
export const GHOST_PATH =
  'M 11.2 13.8 C 7.2 15.3 5.3 19.6 5.5 25.3 C 5.6 27.3 7.3 28.4 9.0 27.4 C 10.3 26.5 11.5 26.6 12.6 27.7 C 13.8 28.9 15.1 29.0 16.0 28.0 C 16.9 29.0 18.2 28.9 19.4 27.7 C 20.5 26.6 21.7 26.5 23.0 27.4 C 24.7 28.4 26.4 27.3 26.5 25.3 C 26.7 19.6 24.8 15.3 20.8 13.8 Z';

export function AeroBuddyDefs({ prefix, tone }: { prefix: string; tone: AeroTone }) {
  return (
    <>
      <radialGradient id={`${prefix}-head`} cx="34%" cy="28%" r="72%" fx="30%" fy="24%">
        <stop offset="0%" stopColor="#ffffff" />
        <stop offset="22%" stopColor={tone.hi} />
        <stop offset="60%" stopColor={tone.mid} />
        <stop offset="100%" stopColor={tone.deep} />
      </radialGradient>
      <radialGradient id={`${prefix}-body`} cx="36%" cy="24%" r="80%" fx="32%" fy="20%">
        <stop offset="0%" stopColor="#ffffff" stopOpacity="0.96" />
        <stop offset="24%" stopColor={tone.hi} stopOpacity="0.94" />
        <stop offset="62%" stopColor={tone.mid} stopOpacity="0.92" />
        <stop offset="100%" stopColor={tone.deep} stopOpacity="0.96" />
      </radialGradient>
      <linearGradient id={`${prefix}-sheen`} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#ffffff" stopOpacity="0.58" />
        <stop offset="48%" stopColor="#ffffff" stopOpacity="0.06" />
        <stop offset="100%" stopColor={tone.rim} stopOpacity="0.38" />
      </linearGradient>
    </>
  );
}

export function AeroBuddyFigure({ prefix, tone }: { prefix: string; tone: AeroTone }) {
  return (
    <>
      <path d={GHOST_PATH} fill={`url(#${prefix}-body)`} stroke={tone.deep} strokeWidth="0.95" strokeLinejoin="round" />
      <path d={GHOST_PATH} fill={`url(#${prefix}-sheen)`} />
      <path d="M 9.1 16.2 C 7.6 18.8 7.3 22.3 7.9 25.1 C 8.6 22.7 9.0 19.4 10.4 16.9 Z" fill="#ffffff" opacity="0.52" />
      <ellipse cx="16" cy="14.7" rx="5.5" ry="1.9" fill={tone.deep} opacity="0.32" />
      <circle cx="16" cy="9.6" r="7.1" fill={`url(#${prefix}-head)`} stroke={tone.deep} strokeWidth="0.95" />
      <path d="M 10.6 8.2 C 11.5 4.5 16.3 3.3 20.3 5.3 C 17.2 4.6 13.0 5.7 11.3 8.9 Z" fill="#ffffff" opacity="0.82" />
      <ellipse cx="13.6" cy="10.3" rx="1.45" ry="2.05" fill="#0b1f3a" />
      <circle cx="13.1" cy="9.45" r="0.58" fill="#ffffff" />
      <circle cx="14.05" cy="11.05" r="0.28" fill="#ffffff" opacity="0.75" />
      <ellipse cx="18.4" cy="10.3" rx="1.45" ry="2.05" fill="#0b1f3a" />
      <circle cx="17.9" cy="9.45" r="0.58" fill="#ffffff" />
      <circle cx="18.85" cy="11.05" r="0.28" fill="#ffffff" opacity="0.75" />
    </>
  );
}

/** Volumetric 3D Aero glass Kiro buddy mascot. */
export function KiroGhost({ size = 18, variant = 'emerald' }: { size?: number; variant?: 'emerald' | 'azure' }) {
  const id = useId();
  const tone = AERO_TONES[variant];
  return (
    <svg className="klm-ghost" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <defs>
        <AeroBuddyDefs prefix={id} tone={tone} />
        <filter id={`${id}-f`} x="-25%" y="-25%" width="150%" height="150%">
          <feDropShadow dx="0" dy="1" stdDeviation="1.1" floodColor="#07254d" floodOpacity="0.38" />
        </filter>
      </defs>
      <g filter={`url(#${id}-f)`}>
        <AeroBuddyFigure prefix={id} tone={tone} />
      </g>
    </svg>
  );
}

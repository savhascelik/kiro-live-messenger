import { useEffect, useId, useState } from 'react';
import { AERO_TONES, AeroBuddyDefs, AeroBuddyFigure } from './KiroGhost';
import { ORBIT, drawOrder, orbitFrame } from './orbit';
import type { OrbitPoint } from './orbit';

const TWINS = [AERO_TONES.emerald, AERO_TONES.azure] as const;

function reducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Animation clock in ms since mount, driven by requestAnimationFrame (frozen at a pose with reduced motion). */
function useClock(): number {
  const [t, setT] = useState(ORBIT.periodMs / 8);
  useEffect(() => {
    if (reducedMotion() || typeof requestAnimationFrame !== 'function') return;
    const start = performance.now();
    let handle = requestAnimationFrame(function tick(now) {
      setT(now - start);
      handle = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(handle);
  }, []);
  return t;
}

function FloorShadow({ p, id }: { p: OrbitPoint; id: string }) {
  const s = p.scale;
  return (
    <ellipse
      cx={p.x}
      cy={p.y + 4.5 * s}
      rx={10.5 * s}
      ry={3.3 * s}
      fill={`url(#${id}-shadow)`}
      opacity={0.32 + 0.36 * s}
    />
  );
}

function Twin({ p, index, id }: { p: OrbitPoint; index: 0 | 1; id: string }) {
  const s = p.scale;
  const bob = Math.sin(p.x / 6) * 1.1;
  return (
    <g transform={`translate(${p.x - 16 * s} ${p.y - 28.5 * s + bob}) scale(${s})`} opacity={0.82 + 0.18 * s} filter={`url(#${id}-glow)`}>
      <AeroBuddyFigure prefix={`${id}-t${index}`} tone={TWINS[index]} />
    </g>
  );
}

function Sparkle({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <path
      transform={`translate(${x} ${y}) scale(${s})`}
      d="M0 -3.2 L0.7 -0.7 L3.2 0 L0.7 0.7 L0 3.2 L-0.7 0.7 L-3.2 0 L-0.7 -0.7 Z"
      fill="#ffffff"
      opacity="0.92"
    />
  );
}

/** Two 3D Aero glass Kiro twins (Emerald-Mint & Sapphire-Azure) orbiting on a luminous tilted 3D ring. */
export function TwinOrbit({ width = 160 }: { width?: number }) {
  const id = useId();
  const t = useClock();
  const frame = orbitFrame(t);
  const [far, near] = drawOrder(frame);
  const pulse = 0.75 + 0.25 * Math.sin((t / ORBIT.periodMs) * Math.PI * 4);
  return (
    <svg className="klm-twins" width={width} height={(width * 84) / 120} viewBox="0 0 120 84" aria-hidden="true">
      <defs>
        <AeroBuddyDefs prefix={`${id}-t0`} tone={TWINS[0]} />
        <AeroBuddyDefs prefix={`${id}-t1`} tone={TWINS[1]} />
        <radialGradient id={`${id}-halo`} cx="50%" cy="48%" r="52%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.92" />
          <stop offset="55%" stopColor="#bfe0ff" stopOpacity="0.42" />
          <stop offset="100%" stopColor="#8fc4ff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}-shadow`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#092d63" stopOpacity="0.65" />
          <stop offset="100%" stopColor="#092d63" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-ring`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#6cf0a3" stopOpacity="0.85" />
          <stop offset="50%" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#5cb3ff" stopOpacity="0.9" />
        </linearGradient>
        <filter id={`${id}-glow`} x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="0" dy="1.2" stdDeviation="1.1" floodColor="#093470" floodOpacity="0.35" />
        </filter>
      </defs>
      <ellipse cx={ORBIT.cx} cy={ORBIT.cy + 2} rx={ORBIT.rx + 15} ry={ORBIT.ry + 17} fill={`url(#${id}-halo)`} />
      <FloorShadow p={frame[far]} id={id} />
      <FloorShadow p={frame[near]} id={id} />
      <ellipse cx={ORBIT.cx} cy={ORBIT.cy} rx={ORBIT.rx + 1.5} ry={ORBIT.ry + 0.8} fill="none" stroke="#3d8eed" strokeOpacity="0.28" strokeWidth="3.2" />
      <ellipse cx={ORBIT.cx} cy={ORBIT.cy} rx={ORBIT.rx} ry={ORBIT.ry} fill="none" stroke={`url(#${id}-ring)`} strokeWidth="1.6" />
      <Twin p={frame[far]} index={far} id={id} />
      <Sparkle x={ORBIT.cx - ORBIT.rx + 3} y={ORBIT.cy - 2} s={0.75 * pulse} />
      <Sparkle x={ORBIT.cx + ORBIT.rx - 2} y={ORBIT.cy + 2} s={0.9 * (1.5 - pulse * 0.5)} />
      <Sparkle x={ORBIT.cx + 6} y={ORBIT.cy + ORBIT.ry} s={0.65 * pulse} />
      <Twin p={frame[near]} index={near} id={id} />
    </svg>
  );
}

import { useEffect, useId, useState } from 'react';
import { GHOST_PATH } from './KiroGhost';
import { ORBIT, drawOrder, orbitFrame } from './orbit';
import type { OrbitPoint } from './orbit';

const TWINS = [
  { light: '#ffffff', body: '#b9a2ff', edge: '#6a4fd6' },
  { light: '#ffffff', body: '#8fe3ff', edge: '#1f7fc4' },
];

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

function Twin({ p, index, id }: { p: OrbitPoint; index: number; id: string }) {
  const s = p.scale;
  const bob = Math.sin(p.x / 6) * 1.2;
  return (
    <g transform={`translate(${p.x - 16 * s} ${p.y - 30 * s + bob}) scale(${s})`} opacity={0.75 + 0.25 * s}>
      <path d={GHOST_PATH} fill={`url(#${id}-t${index})`} stroke={TWINS[index]?.edge} strokeWidth="1.2" filter={`url(#${id}-glow)`} />
      <ellipse cx="12.5" cy="14" rx="1.9" ry="2.6" fill="#16324f" />
      <ellipse cx="19.5" cy="14" rx="1.9" ry="2.6" fill="#16324f" />
      <ellipse cx="11" cy="10" rx="3" ry="1.6" fill="#ffffff" opacity="0.6" />
    </g>
  );
}

/** Two glowing Kiro twins circling each other on a tilted 3D-looking orbit. */
export function TwinOrbit({ width = 160 }: { width?: number }) {
  const id = useId();
  const frame = orbitFrame(useClock());
  const [far, near] = drawOrder(frame);
  return (
    <svg className="klm-twins" width={width} height={(width * 80) / 120} viewBox="0 0 120 80" aria-hidden="true">
      <defs>
        {TWINS.map((c, i) => (
          <radialGradient key={i} id={`${id}-t${i}`} cx="40%" cy="30%" r="80%">
            <stop offset="0" stopColor={c.light} />
            <stop offset="1" stopColor={c.body} />
          </radialGradient>
        ))}
        <radialGradient id={`${id}-halo`} cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.9" />
          <stop offset="1" stopColor="#8fc4ff" stopOpacity="0" />
        </radialGradient>
        <filter id={`${id}-glow`} x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="1.8" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <ellipse cx={ORBIT.cx} cy={ORBIT.cy} rx={ORBIT.rx + 14} ry={ORBIT.ry + 16} fill={`url(#${id}-halo)`} />
      <ellipse cx={ORBIT.cx} cy={ORBIT.cy} rx={ORBIT.rx} ry={ORBIT.ry} fill="none" stroke="#ffffff" strokeOpacity="0.7" strokeWidth="1" strokeDasharray="2 3" />
      <Twin p={frame[far]} index={far} id={id} />
      <Twin p={frame[near]} index={near} id={id} />
    </svg>
  );
}

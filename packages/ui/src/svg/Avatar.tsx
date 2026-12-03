import { useId } from 'react';
import type { ReactElement } from 'react';
import { fnv1a } from './hash';

type Head = (c: string) => ReactElement;
const HEADS: Head[] = [
  (c) => <circle cx="24" cy="22" r="10" fill={c} />,
  (c) => <rect x="14" y="12" width="20" height="20" rx="5" fill={c} />,
  (c) => <ellipse cx="24" cy="22" rx="9" ry="11" fill={c} />,
  (c) => <path d="M24 11 L35 22 L24 33 L13 22 Z" fill={c} />,
];
const ACCESSORIES: (() => ReactElement)[] = [
  () => <path d="M14 15 Q24 5 34 15 Z" fill="#16324f" />,
  () => <rect x="16" y="19" width="16" height="4" rx="2" fill="#16324f" opacity="0.85" />,
  () => <polygon points="17,10 20,4 24,9 28,4 31,10" fill="#f2b632" />,
  () => <circle cx="24" cy="7" r="3" fill="#ffffff" stroke="#16324f" strokeWidth="1" />,
];

export function avatarParts(seed: string): { hue: number; head: number; accessory: number } {
  const h = fnv1a(seed);
  return { hue: h % 360, head: (h >>> 9) % HEADS.length, accessory: (h >>> 17) % ACCESSORIES.length };
}

export function Avatar({ seed, size = 32 }: { seed: string; size?: number }) {
  const id = useId();
  const { hue, head, accessory } = avatarParts(seed);
  const tile1 = `hsl(${hue} 70% 80%)`;
  const tile2 = `hsl(${(hue + 40) % 360} 70% 62%)`;
  const skin = `hsl(${(hue + 200) % 360} 55% 45%)`;
  const Head = HEADS[head] ?? HEADS[0]!;
  const Acc = ACCESSORIES[accessory] ?? ACCESSORIES[0]!;
  return (
    <svg className="klm-avatar" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-t`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={tile1} />
          <stop offset="1" stopColor={tile2} />
        </linearGradient>
      </defs>
      <rect x="1.5" y="1.5" width="45" height="45" rx="8" fill={`url(#${id}-t)`} stroke="#7ba6df" strokeWidth="2" />
      <ellipse cx="24" cy="42" rx="14" ry="8" fill={skin} opacity="0.9" />
      {Head(skin)}
      <Acc />
      <circle cx="20.5" cy="22" r="1.4" fill="#ffffff" />
      <circle cx="27.5" cy="22" r="1.4" fill="#ffffff" />
    </svg>
  );
}

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { fnv1a } from '../src/svg/hash';
import { Avatar } from '../src/svg/Avatar';
import { KiroGhost } from '../src/svg/KiroGhost';
import { StatusOrb } from '../src/svg/StatusOrb';
import { TwinOrbit } from '../src/svg/TwinOrbit';

const strip = (html: string): string => html.replace(/id="[^"]*"/g, '').replace(/url\(#[^)]*\)/g, '');

describe('svg', () => {
  it('hashes deterministically', () => {
    expect(fnv1a('abc')).toBe(fnv1a('abc'));
    expect(fnv1a('abc')).not.toBe(fnv1a('abd'));
    expect(fnv1a('')).toBe(0x811c9dc5);
  });

  it('renders identical avatars for the same seed and different ones for different seeds', () => {
    const a = strip(renderToStaticMarkup(<Avatar seed="window:c:/one" />));
    expect(strip(renderToStaticMarkup(<Avatar seed="window:c:/one" />))).toBe(a);
    const others = ['two', 'three', 'four', 'five'].map((s) => strip(renderToStaticMarkup(<Avatar seed={s} />)));
    expect(others.some((o) => o !== a)).toBe(true);
    expect(new Set(others).size).toBeGreaterThan(1);
  });

  it('renders an orb per status and 3D Aero glass mascots', () => {
    expect(renderToStaticMarkup(<StatusOrb status="busy" />)).toContain('#e03c31');
    expect(renderToStaticMarkup(<StatusOrb status="online" />)).toContain('#4cd44c');
    expect(renderToStaticMarkup(<KiroGhost />)).toContain('#29c968');
    const twins = renderToStaticMarkup(<TwinOrbit />);
    expect(twins).toContain('#29c968');
    expect(twins).toContain('#2b8bf3');
  });
});

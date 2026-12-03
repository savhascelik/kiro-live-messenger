import { describe, expect, it } from 'vitest';
import { CooldownMap, TokenBucket } from '../src';

describe('TokenBucket', () => {
  it('allows capacity, refuses with retryAfterMs, refills one token per interval', () => {
    let t = 0;
    const b = new TokenBucket({ capacity: 5, refillMs: 2000 }, () => t);
    for (let i = 0; i < 5; i++) expect(b.take()).toEqual({ ok: true });
    expect(b.take()).toEqual({ ok: false, retryAfterMs: 2000 });
    t = 500;
    expect(b.take()).toEqual({ ok: false, retryAfterMs: 1500 });
    t = 2000;
    expect(b.take()).toEqual({ ok: true });
    expect(b.take().ok).toBe(false);
  });
  it('never exceeds capacity', () => {
    let t = 0;
    const b = new TokenBucket({ capacity: 2, refillMs: 10 }, () => t);
    t = 10_000;
    expect([b.take().ok, b.take().ok, b.take().ok]).toEqual([true, true, false]);
  });
});

describe('CooldownMap', () => {
  it('enforces the cooldown per key', () => {
    let t = 1000;
    const c = new CooldownMap(30000, () => t);
    expect(c.hit('a>b')).toEqual({ ok: true });
    t = 11000;
    expect(c.hit('a>b')).toEqual({ ok: false, retryAfterMs: 20000 });
    expect(c.hit('a>c')).toEqual({ ok: true });
    t = 31000;
    expect(c.hit('a>b')).toEqual({ ok: true });
  });
  it('evicts when full', () => {
    let t = 0;
    const c = new CooldownMap(100, () => t, 2);
    c.hit('a');
    t = 1;
    c.hit('b');
    t = 2;
    expect(c.hit('c')).toEqual({ ok: true });
    expect(c.hit('b').ok).toBe(false);
  });
});
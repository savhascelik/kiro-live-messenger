import { describe, expect, it } from 'vitest';
import { OutboundGuard } from '../src/outbound';

describe('OutboundGuard', () => {
  it('sanitizes chat and reports refusals', () => {
    let t = 0;
    const g = new OutboundGuard(() => t);
    expect(g.prepareChat('  hello  ')).toEqual({ ok: true, value: 'hello' });
    expect(g.prepareChat('   ')).toMatchObject({ ok: false, code: 'empty' });
    expect(g.prepareChat('ab '.repeat(94))).toMatchObject({ ok: false, code: 'too_long' });
    expect(g.prepareChat('```js\nconst a = 1;\n```')).toMatchObject({ ok: false, code: 'looks_like_code' });
  });
  it('rate limits chat after 5 messages', () => {
    let t = 0;
    const g = new OutboundGuard(() => t);
    for (let i = 0; i < 5; i++) expect(g.prepareChat('hi').ok).toBe(true);
    const r = g.prepareChat('hi');
    expect(r).toMatchObject({ ok: false, code: 'rate_limited' });
    t = 2000;
    expect(g.prepareChat('hi').ok).toBe(true);
  });
  it('enforces the 30 s nudge cooldown per target', () => {
    let t = 0;
    const g = new OutboundGuard(() => t);
    expect(g.prepareNudge('bob').ok).toBe(true);
    t = 10000;
    expect(g.prepareNudge('bob')).toMatchObject({ ok: false, code: 'cooldown', retryAfterMs: 20000 });
    expect(g.prepareNudge('carol').ok).toBe(true);
    t = 30000;
    expect(g.prepareNudge('bob').ok).toBe(true);
    expect(g.prepareNudge('NOT A HANDLE')).toMatchObject({ ok: false, code: 'bad_request' });
  });
  it('validates search and contact input', () => {
    const g = new OutboundGuard(() => 0);
    expect(g.prepareSearch('@Al')).toEqual({ ok: true, value: 'al' });
    expect(g.prepareSearch('a')).toMatchObject({ ok: false, code: 'bad_request' });
    expect(g.prepareContact('@Bob_1')).toEqual({ ok: true, value: 'bob_1' });
    expect(g.prepareContact('x')).toMatchObject({ ok: false, code: 'bad_request' });
  });
});
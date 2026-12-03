import { resolve, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildCsp } from '../src/http/headers';
import { resolveStaticPath } from '../src/http/static';

const root = resolve('/srv/public');

describe('resolveStaticPath', () => {
  it('maps normal paths inside the root', () => {
    expect(resolveStaticPath(root, '/app.js?x=1')).toEqual({ kind: 'ok', path: root + sep + 'app.js' });
    expect(resolveStaticPath(root, '/')).toEqual({ kind: 'ok', path: root });
  });
  it('rejects traversal, dotfiles and odd characters', () => {
    for (const p of ['/../package.json', '/%2e%2e/x', '/a/../../x', '/.env', '/a/.git/config', '/a%5Cb', '/C:/x', '/x:stream']) {
      expect(resolveStaticPath(root, p).kind).toBe('notfound');
    }
    expect(resolveStaticPath(root, '/%00')).toEqual({ kind: 'bad' });
    expect(resolveStaticPath(root, '/%E0%A4%A')).toEqual({ kind: 'bad' });
  });
});

describe('buildCsp', () => {
  it('maps http origins to ws origins and keeps the policy strict', () => {
    const csp = buildCsp(['https://livemessenger.flownie.com', 'http://localhost:8080']);
    expect(csp).toContain("connect-src 'self' wss://livemessenger.flownie.com ws://localhost:8080");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toMatch(/https?:\/\/(?!localhost)/);
  });
});
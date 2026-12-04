import { PassThrough } from 'node:stream';
import type { IncomingMessage } from 'node:http';
import { MAX_CONNECTIONS_PER_IP } from '@kiro-live-messenger/protocol';
import { describe, expect, it, vi } from 'vitest';
import { clientIp, createUpgradeHandler } from '../src/ws/upgrade';
import type { UpgradeOptions } from '../src/ws/upgrade';
const logger = { log: vi.fn() };
function req(headers: Record<string, string | string[]>, remote = '10.0.0.1'): IncomingMessage {
  return { url: '/ws', method: 'GET', headers, socket: { remoteAddress: remote } } as unknown as IncomingMessage;
}
describe('clientIp', () => {
  it('ignores X-Forwarded-For unless the proxy is trusted', () => {
    expect(clientIp(req({ 'x-forwarded-for': '1.2.3.4' }), false)).toBe('10.0.0.1');
  });
  it('uses the rightmost entry so a spoofed leftmost value is ignored', () => {
    expect(clientIp(req({ 'x-forwarded-for': '6.6.6.6, 203.0.113.9' }), true)).toBe('203.0.113.9');
  });
  it('prefers CF-Connecting-IP behind a trusted proxy', () => {
    expect(clientIp(req({ 'cf-connecting-ip': ' 198.51.100.7 ', 'x-forwarded-for': '6.6.6.6, 203.0.113.9' }), true)).toBe('198.51.100.7');
    expect(clientIp(req({ 'cf-connecting-ip': ['', '198.51.100.8'] }), true)).toBe('198.51.100.8');
  });
  it('falls back to X-Forwarded-For, then the socket, when CF-Connecting-IP is empty', () => {
    expect(clientIp(req({ 'cf-connecting-ip': '  ', 'x-forwarded-for': '203.0.113.9' }), true)).toBe('203.0.113.9');
    expect(clientIp(req({ 'cf-connecting-ip': '' }), true)).toBe('10.0.0.1');
    expect(clientIp({ headers: {}, socket: {} } as unknown as IncomingMessage, true)).toBe('unknown');
  });
  it('ignores CF-Connecting-IP when the proxy is not trusted', () => {
    expect(clientIp(req({ 'cf-connecting-ip': '198.51.100.7' }), false)).toBe('10.0.0.1');
  });
});
describe('per-IP slot release', () => {
  it('frees the slot when ws rejects the upgrade', async () => {
    const onSocket = vi.fn();
    const h = createUpgradeHandler({ allowedOrigins: [], trustProxy: false, connectRate: { capacity: 100, refillMs: 1 }, onSocket }, logger as never);
    const bad = { upgrade: 'websocket', connection: 'Upgrade' };
    for (let i = 0; i < MAX_CONNECTIONS_PER_IP + 1; i++) {
      const socket = new PassThrough();
      h.handle(req(bad), socket as never, Buffer.alloc(0));
      socket.destroy();
      await new Promise((r) => setImmediate(r));
    }
    const refused: string[] = [];
    const sock = new PassThrough();
    sock.on('data', (d: Buffer) => refused.push(d.toString()));
    h.handle(req(bad), sock as never, Buffer.alloc(0));
    // Not refused with 429 for ip_limit: the slot count stayed below the cap.
    expect(refused.join('')).not.toContain('429');
    h.close();
  });
});
describe('REQUIRE_CLIENT_AGENT', () => {
  function attempt(headers: Record<string, string>, extra: Partial<UpgradeOptions> = {}): string {
    const opts: UpgradeOptions = { allowedOrigins: ['https://livemessenger.flownie.com'], trustProxy: false, onSocket: vi.fn(), ...extra };
    const h = createUpgradeHandler(opts, logger as never);
    const out: string[] = [];
    const sock = new PassThrough();
    sock.on('data', (d: Buffer) => out.push(d.toString()));
    h.handle(req({ upgrade: 'websocket', connection: 'Upgrade', ...headers }), sock as never, Buffer.alloc(0));
    h.close();
    return out.join('');
  }
  it('refuses Origin-less clients without the extension User-Agent when enabled', () => {
    logger.log.mockClear();
    expect(attempt({ 'user-agent': 'curl/8.0' }, { requireClientAgent: true })).toContain('403 Forbidden');
    expect(attempt({}, { requireClientAgent: true })).toContain('403 Forbidden');
    expect(logger.log).toHaveBeenCalledWith('info', 'conn_refused', { reason: 'agent' });
  });
  it('lets the extension and allowed browser origins through when enabled', () => {
    expect(attempt({ 'user-agent': 'kiro-live-messenger/1.0.0' }, { requireClientAgent: true })).not.toContain('403');
    expect(attempt({ origin: 'https://livemessenger.flownie.com', 'user-agent': 'Mozilla/5.0' }, { requireClientAgent: true })).not.toContain('403');
  });
  it('accepts any agent when disabled, as before', () => {
    expect(attempt({ 'user-agent': 'curl/8.0' })).not.toContain('403');
  });
});

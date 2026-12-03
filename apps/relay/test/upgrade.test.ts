import { PassThrough } from 'node:stream';
import type { IncomingMessage } from 'node:http';
import { describe, expect, it, vi } from 'vitest';
import { clientIp, createUpgradeHandler } from '../src/ws/upgrade';

const logger = { log: vi.fn() };

function req(headers: Record<string, string>, remote = '10.0.0.1'): IncomingMessage {
  return { url: '/ws', method: 'GET', headers, socket: { remoteAddress: remote } } as unknown as IncomingMessage;
}

describe('clientIp', () => {
  it('ignores X-Forwarded-For unless the proxy is trusted', () => {
    expect(clientIp(req({ 'x-forwarded-for': '1.2.3.4' }), false)).toBe('10.0.0.1');
  });
  it('uses the rightmost entry so a spoofed leftmost value is ignored', () => {
    expect(clientIp(req({ 'x-forwarded-for': '6.6.6.6, 203.0.113.9' }), true)).toBe('203.0.113.9');
  });
});

describe('per-IP slot release', () => {
  it('frees the slot when ws rejects the upgrade', async () => {
    const onSocket = vi.fn();
    const h = createUpgradeHandler({ allowedOrigins: [], trustProxy: false, connectRate: { capacity: 100, refillMs: 1 }, onSocket }, logger as never);
    const bad = { upgrade: 'websocket', connection: 'Upgrade' };
    for (let i = 0; i < 9; i++) {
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
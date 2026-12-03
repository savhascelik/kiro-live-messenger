import { CONNECT_RATE, MAX_CONNECTIONS_PER_IP, MAX_FRAME_BYTES, TokenBucket } from '@kiro-live-messenger/protocol';
import type { BucketConfig } from '@kiro-live-messenger/protocol';
import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocketServer } from 'ws';
import type { WebSocket } from 'ws';
import type { Logger } from '../log';

export interface UpgradeOptions {
  allowedOrigins: string[];
  trustProxy: boolean;
  connectRate?: BucketConfig;
  onSocket(ws: WebSocket, ip: string): void;
}

interface IpState {
  open: number;
  bucket: TokenBucket;
}

export function clientIp(req: IncomingMessage, trustProxy: boolean): string {
  if (trustProxy) {
    const xff = req.headers['x-forwarded-for'];
    // The proxy appends the real peer address on the right; left entries are client-controlled.
    const last = (Array.isArray(xff) ? xff.join(',') : xff)?.split(',').pop()?.trim();
    if (last) return last;
  }
  return req.socket.remoteAddress ?? 'unknown';
}

export function createUpgradeHandler(options: UpgradeOptions, logger: Logger) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_FRAME_BYTES, perMessageDeflate: false, clientTracking: false });
  const perIp = new Map<string, IpState>();

  function refuse(socket: Duplex, code: number, text: string, reason: string): void {
    logger.log('info', 'conn_refused', { reason });
    socket.end(`HTTP/1.1 ${code} ${text}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
    socket.destroy();
  }

  function handle(req: IncomingMessage, socket: Duplex, head: Buffer): void {
    const path = (req.url ?? '').split('?')[0];
    if (path !== '/ws') return refuse(socket, 404, 'Not Found', 'path');
    const origin = req.headers.origin;
    if (origin !== undefined && !options.allowedOrigins.includes(origin)) return refuse(socket, 403, 'Forbidden', 'origin');
    const ip = clientIp(req, options.trustProxy);
    if (perIp.size > 10000) for (const [k, v] of perIp) if (v.open === 0) perIp.delete(k);
    let state = perIp.get(ip);
    if (!state) {
      state = { open: 0, bucket: new TokenBucket(options.connectRate ?? CONNECT_RATE, Date.now) };
      perIp.set(ip, state);
    }
    if (state.open >= MAX_CONNECTIONS_PER_IP || !state.bucket.take().ok) {
      return refuse(socket, 429, 'Too Many Requests', 'ip_limit');
    }
    state.open++;
    let released = false;
    socket.once('close', () => {
      if (released) return;
      released = true;
      const s = perIp.get(ip);
      if (s) s.open = Math.max(0, s.open - 1);
    });
    wss.handleUpgrade(req, socket, head, (ws) => {
      options.onSocket(ws, ip);
    });
  }
  return { handle, close: () => wss.close() };
}
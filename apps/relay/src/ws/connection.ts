import { randomBytes } from 'node:crypto';
import {
  FRAME_RATE,
  HEARTBEAT_MS,
  HELLO_TIMEOUT_MS,
  IDLE_TIMEOUT_MS,
  MAX_BAD_FRAMES,
  TokenBucket,
  parseClientFrame,
} from '@kiro-live-messenger/protocol';
import type { ClientFrame, ServerFrame } from '@kiro-live-messenger/protocol';
import type { RawData, WebSocket } from 'ws';
import type { Logger } from '../log';

export const MAX_BUFFERED_BYTES = 1024 * 1024;
export type Hello = Extract<ClientFrame, { t: 'hello' }>;

/** What the hub needs from a connection. Tests use a fake. */
export interface Conn {
  send(frame: ServerFrame): void;
  close(code: number): void;
}

export interface ConnectionHandlers {
  onHello(conn: Connection, frame: Hello): void;
  onFrame(conn: Connection, frame: ClientFrame): void;
  onClose(conn: Connection): void;
}

export interface ConnectionOptions {
  helloTimeoutMs?: number;
  heartbeatMs?: number;
  idleTimeoutMs?: number;
}

export class Connection implements Conn {
  readonly nonce = randomBytes(32).toString('base64url');
  ready = false;
  private closed = false;
  private badFrames = 0;
  private warnedSlow = false;
  private lastActivity = Date.now();
  private readonly frames = new TokenBucket(FRAME_RATE, Date.now);
  private readonly helloTimer: NodeJS.Timeout;
  private readonly beat: NodeJS.Timeout;

  constructor(
    private readonly ws: WebSocket,
    private readonly logger: Logger,
    private readonly handlers: ConnectionHandlers,
    options: ConnectionOptions = {},
  ) {
    this.send({ t: 'challenge', v: 1, nonce: this.nonce });
    this.helloTimer = setTimeout(() => {
      if (this.ready) return;
      this.send({ t: 'hello_error', code: 'hello_timeout' });
      this.close(4000);
    }, options.helloTimeoutMs ?? HELLO_TIMEOUT_MS);
    const idle = options.idleTimeoutMs ?? IDLE_TIMEOUT_MS;
    this.beat = setInterval(() => {
      if (Date.now() - this.lastActivity > idle) return this.ws.terminate();
      if (this.ws.readyState === 1) this.ws.ping();
    }, options.heartbeatMs ?? HEARTBEAT_MS);
    ws.on('message', (data, isBinary) => this.onMessage(data, isBinary));
    ws.on('pong', () => (this.lastActivity = Date.now()));
    ws.on('error', () => undefined);
    ws.on('close', () => this.cleanup());
  }

  send(frame: ServerFrame): void {
    if (this.closed || this.ws.readyState !== 1) return;
    if (this.ws.bufferedAmount > MAX_BUFFERED_BYTES) {
      if (!this.warnedSlow) this.logger.log('warn', 'slow_consumer');
      this.warnedSlow = true;
      return;
    }
    this.ws.send(JSON.stringify(frame));
  }

  close(code: number): void {
    if (this.closed) return;
    try {
      this.ws.close(code);
    } catch {
      this.ws.terminate();
    }
  }

  private onMessage(data: RawData, isBinary: boolean): void {
    this.lastActivity = Date.now();
    if (isBinary) return this.close(1008);
    if (!this.frames.take().ok) {
      this.logger.log('warn', 'rate_close');
      return this.close(1008);
    }
    const frame = parseClientFrame(data.toString());
    if (!frame) {
      this.logger.log('warn', 'bad_frame');
      this.send({ t: 'error', id: null, code: 'bad_request', retryAfterMs: null });
      if (++this.badFrames >= MAX_BAD_FRAMES) this.close(1008);
      return;
    }
    if (!this.ready) {
      if (frame.t !== 'hello') return this.close(1008);
      return this.handlers.onHello(this, frame);
    }
    if (frame.t === 'hello') return this.close(1008);
    if (frame.t === 'ping') return this.send({ t: 'pong' });
    this.handlers.onFrame(this, frame);
  }

  private cleanup(): void {
    if (this.closed) return;
    this.closed = true;
    clearTimeout(this.helloTimer);
    clearInterval(this.beat);
    this.handlers.onClose(this);
  }
}
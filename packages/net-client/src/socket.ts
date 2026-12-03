import { MAX_SERVER_FRAME_BYTES } from '@kiro-live-messenger/protocol';
import WebSocket from 'ws';

export interface SocketLike {
  send(data: string): void;
  close(code?: number): void;
  onopen: (() => void) | null;
  onmessage: ((data: string) => void) | null;
  onclose: ((code: number) => void) | null;
  onerror: (() => void) | null;
}

class WsSocket implements SocketLike {
  onopen: (() => void) | null = null;
  onmessage: ((data: string) => void) | null = null;
  onclose: ((code: number) => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(private readonly ws: WebSocket) {
    ws.on('open', () => this.onopen?.());
    ws.on('message', (data, isBinary) => {
      if (!isBinary) this.onmessage?.(data.toString());
    });
    ws.on('close', (code) => this.onclose?.(code));
    ws.on('error', () => this.onerror?.());
  }
  send(data: string): void {
    this.ws.send(data);
  }
  close(code = 1000): void {
    if (this.ws.readyState === WebSocket.CONNECTING) this.ws.terminate();
    else this.ws.close(code);
  }
}

export function createWsSocket(url: string): SocketLike {
  return new WsSocket(
    new WebSocket(url, {
      handshakeTimeout: 10000,
      maxPayload: MAX_SERVER_FRAME_BYTES,
      perMessageDeflate: false,
      headers: { 'User-Agent': 'kiro-live-messenger/1.0.0' },
    }),
  );
}
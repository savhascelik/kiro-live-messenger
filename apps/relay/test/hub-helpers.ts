import { generateIdentity, signChallenge } from '@kiro-live-messenger/net-client';
import type { ClientFrame, ServerFrame } from '@kiro-live-messenger/protocol';
import { Hub } from '../src/hub/hub';
import { MemoryStore } from '../src/store/memoryStore';
import type { Conn, Hello } from '../src/ws/connection';

export class FakeConn implements Conn {
  frames: ServerFrame[] = [];
  closed: number | null = null;
  send(frame: ServerFrame): void {
    this.frames.push(frame);
  }
  close(code: number): void {
    this.closed = code;
  }
  of<T extends ServerFrame['t']>(t: T): Array<Extract<ServerFrame, { t: T }>> {
    return this.frames.filter((f): f is Extract<ServerFrame, { t: T }> => f.t === t);
  }
  codes(): string[] {
    return this.of('error').map((e) => e.code);
  }
}

export const NONCE = 'N'.repeat(43);
export const silent = { log: () => undefined, ipHash: () => 'x' };

export function makeHub(now: () => number = Date.now) {
  return new Hub({ store: new MemoryStore(), logger: silent, now });
}

export function keyHello(handle: string, over: Partial<Pick<Hello, 'status' | 'prefs' | 'pm'>> = {}, id = generateIdentity()): Hello {
  return {
    t: 'hello', v: 1, client: 'extension', status: 'online', pm: '', prefs: { searchable: false, allowNudges: true }, ...over,
    auth: { kind: 'key', handle, publicKey: id.publicKey, signature: signChallenge(id, NONCE, handle) },
  };
}

export function user(hub: Hub, handle: string, over: Partial<Pick<Hello, 'status' | 'prefs' | 'pm'>> = {}): FakeConn {
  const conn = new FakeConn();
  if (!hub.hello(conn, keyHello(handle, over), NONCE)) throw new Error(`hello failed for ${handle}`);
  return conn;
}

export function guest(hub: Hub, over: Partial<Pick<Hello, 'status' | 'prefs'>> = {}): { conn: FakeConn; handle: string } {
  const conn = new FakeConn();
  hub.hello(conn, { t: 'hello', v: 1, client: 'web', auth: { kind: 'guest' }, status: 'online', pm: '', prefs: { searchable: false, allowNudges: true }, ...over }, NONCE);
  return { conn, handle: conn.of('welcome')[0]?.handle ?? '' };
}

export const send = (hub: Hub, conn: FakeConn, frame: ClientFrame) => hub.handle(conn, frame);
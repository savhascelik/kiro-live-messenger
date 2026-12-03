import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RelayClient, createWsSocket, generateIdentity, signChallenge } from '@kiro-live-messenger/net-client';
import type { ConnectParams, IdentityStore, RelayClientEvent, StoredIdentity } from '@kiro-live-messenger/net-client';
import { WebSocket } from 'ws';
import { startRelay } from '../../src/relay';
import type { RelayConfig } from '../../src/config';
import type { RunningRelay } from '../../src/relay';

export interface TestRelay extends RunningRelay {
  dataDir: string;
  showcaseDir: string;
  url: string;
  cleanup(): Promise<void>;
}

export async function startTestRelay(opts: { dataDir?: string; config?: Partial<RelayConfig> } = {}): Promise<TestRelay> {
  const root = mkdtempSync(join(tmpdir(), 'klm-relay-'));
  const dataDir = opts.dataDir ?? join(root, 'data');
  const showcaseDir = join(root, 'public');
  mkdirSync(showcaseDir, { recursive: true });
  writeFileSync(join(showcaseDir, 'index.html'), '<!doctype html><title>showcase</title>');
  writeFileSync(join(showcaseDir, '.secret'), 'hidden');
  const silent = { log: () => undefined, ipHash: () => 'x' };
  const relay = await startRelay(
    { port: 0, host: '127.0.0.1', dataDir, showcaseDir, ...opts.config },
    { logger: silent, connectRate: { capacity: 1000, refillMs: 1 } },
  );
  return {
    ...relay,
    dataDir,
    showcaseDir,
    url: `ws://127.0.0.1:${relay.port}/ws`,
    cleanup: async () => {
      await relay.close();
      rmSync(root, { recursive: true, force: true });
    },
  };
}

export class MemoryIdentity implements IdentityStore {
  saved: StoredIdentity | null = null;
  async load() {
    return this.saved;
  }
  async save(identity: StoredIdentity) {
    this.saved = identity;
  }
}

export interface TestClient {
  client: RelayClient;
  events: RelayClientEvent[];
  store: MemoryIdentity;
  waitFor(pred: (e: RelayClientEvent) => boolean, ms?: number): Promise<RelayClientEvent>;
}

export function waitUntil<T>(find: () => T | undefined, ms = 3000): Promise<T> {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const tick = () => {
      const v = find();
      if (v !== undefined) return resolve(v);
      if (Date.now() - start > ms) return reject(new Error('timeout waiting for condition'));
      setTimeout(tick, 10);
    };
    tick();
  });
}

export function makeClient(url: string, store = new MemoryIdentity()): TestClient {
  const events: RelayClientEvent[] = [];
  const client = new RelayClient({
    url, version: '1.0.0', identityStore: store, createSocket: createWsSocket,
    now: Date.now, random: Math.random, setTimeout: (fn, ms) => setTimeout(fn, ms), clearTimeout: (h) => clearTimeout(h as NodeJS.Timeout),
  });
  client.on((e) => events.push(e));
  const waitFor = (pred: (e: RelayClientEvent) => boolean, ms = 3000) => waitUntil(() => events.find(pred), ms);
  return { client, events, store, waitFor };
}

export function params(handle: string, over: Partial<ConnectParams> = {}): ConnectParams {
  return { handle, status: 'online', pm: '', prefs: { searchable: false, allowNudges: true }, ...over };
}

export async function signIn(url: string, handle: string, over: Partial<ConnectParams> = {}, store?: MemoryIdentity): Promise<TestClient> {
  const c = makeClient(url, store);
  await c.client.connect(params(handle, over));
  await c.waitFor((e) => e.type === 'state' && (e.state === 'connected' || e.state === 'error'));
  return c;
}

export type Frame = Record<string, unknown> & { t: string };

export class Raw {
  frames: Frame[] = [];
  closeCode: number | null = null;
  constructor(readonly ws: WebSocket) {
    ws.on('message', (d) => this.frames.push(JSON.parse(d.toString()) as Frame));
    ws.on('close', (code) => (this.closeCode = code));
    ws.on('error', () => undefined);
  }
  static async open(url: string, headers: Record<string, string> = {}): Promise<Raw> {
    const ws = new WebSocket(url, { headers });
    const raw = new Raw(ws);
    await new Promise<void>((resolve, reject) => {
      ws.once('open', () => resolve());
      ws.once('error', reject);
      ws.once('unexpected-response', (_req, res) => reject(new Error(`status ${res.statusCode}`)));
    });
    return raw;
  }
  /** Signs in like the browser showcase does: client 'web' with its own Ed25519 key. */
  static async keyed(url: string, handle: string, prefs = { searchable: false, allowNudges: true }, status = 'online'): Promise<Raw> {
    const raw = await Raw.open(url);
    const nonce = (await raw.waitFor('challenge'))['nonce'] as string;
    const id = generateIdentity();
    const auth = { kind: 'key', handle, publicKey: id.publicKey, signature: signChallenge(id, nonce, handle) };
    raw.send({ t: 'hello', v: 1, client: 'web', auth, status, pm: '', prefs });
    await raw.waitFor('welcome');
    return raw;
  }
  send(frame: unknown): void {
    this.ws.send(typeof frame === 'string' ? frame : JSON.stringify(frame));
  }
  waitFor(t: string, pred: (f: Frame) => boolean = () => true, ms = 3000): Promise<Frame> {
    return waitUntil(() => this.frames.find((f) => f.t === t && pred(f)), ms);
  }
  closed(ms = 3000): Promise<number> {
    return waitUntil(() => this.closeCode ?? undefined, ms);
  }
}
import { request } from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { Raw, startTestRelay } from './helpers';
import type { TestRelay } from './helpers';

let relay: TestRelay | undefined;
afterEach(async () => {
  await relay?.cleanup();
  relay = undefined;
});

function get(port: number, path: string, method = 'GET'): Promise<{ status: number; headers: Record<string, unknown>; body: string }> {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path, method }, (res) => {
      let body = '';
      res.on('data', (d) => (body += d));
      res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body }));
    });
    req.on('error', reject);
    req.end();
  });
}

describe('http', () => {
  it('serves the showcase with security headers and blocks traversal', async () => {
    relay = await startTestRelay();
    const index = await get(relay.port, '/');
    expect(index.status).toBe(200);
    expect(index.body).toContain('showcase');
    expect(String(index.headers['content-security-policy'])).toContain("default-src 'self'");
    expect(String(index.headers['content-security-policy'])).toContain('wss://livemessenger.flownie.com');
    expect(index.headers['x-content-type-options']).toBe('nosniff');
    expect(index.headers['x-frame-options']).toBe('DENY');
    expect((await get(relay.port, '/../package.json')).status).toBe(404);
    expect((await get(relay.port, '/%2e%2e/package.json')).status).toBe(404);
    expect((await get(relay.port, '/.secret')).status).toBe(404);
    expect((await get(relay.port, '/missing.js')).status).toBe(404);
    expect((await get(relay.port, '/', 'POST')).status).toBe(405);
    const health = await get(relay.port, '/healthz');
    expect(JSON.parse(health.body)).toMatchObject({ ok: true });
  });

  it('refuses foreign origins and other paths on upgrade', async () => {
    relay = await startTestRelay();
    await expect(Raw.open(relay.url, { Origin: 'https://evil.example' })).rejects.toThrow('403');
    await expect(Raw.open(`ws://127.0.0.1:${relay.port}/other`)).rejects.toThrow('404');
    const ok = await Raw.open(relay.url, { Origin: 'https://livemessenger.flownie.com' });
    await ok.waitFor('challenge');
    ok.ws.close();
  });

  it('closes on binary frames, bad frames and frames before hello', async () => {
    relay = await startTestRelay();
    const binary = await Raw.open(relay.url);
    await binary.waitFor('challenge');
    binary.ws.send(Buffer.from([1, 2, 3]));
    expect(await binary.closed()).toBe(1008);
    const early = await Raw.open(relay.url);
    await early.waitFor('challenge');
    early.send({ t: 'lobby_join' });
    expect(await early.closed()).toBe(1008);
    const bad = await Raw.open(relay.url);
    await bad.waitFor('challenge');
    for (let i = 0; i < 3; i++) bad.send('{"nope":1}');
    expect(await bad.closed()).toBe(1008);
  });
});
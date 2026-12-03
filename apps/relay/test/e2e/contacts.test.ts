import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { Raw, startTestRelay } from './helpers';
import type { TestRelay } from './helpers';

let relay: TestRelay | undefined;
const open: Raw[] = [];
async function keyed(url: string, handle: string): Promise<Raw> {
  const raw = await Raw.keyed(url, handle);
  open.push(raw);
  return raw;
}
afterEach(async () => {
  for (const raw of open.splice(0)) raw.ws.terminate();
  await relay?.cleanup();
  relay = undefined;
});

async function friends(url: string): Promise<[Raw, Raw]> {
  const a = await keyed(url, 'alice');
  const b = await keyed(url, 'bobby');
  a.send({ t: 'contact_add', id: 'r1', handle: 'bobby' });
  await b.waitFor('contact_request');
  b.send({ t: 'contact_respond', handle: 'alice', accept: true });
  await a.waitFor('contacts', (f) => (f['contacts'] as unknown[]).length === 1);
  return [a, b];
}

describe('1:1 messages over the wire', () => {
  it('lets a browser user and an accepted contact chat, and refuses strangers', async () => {
    relay = await startTestRelay();
    const [a, b] = await friends(relay.url);
    a.send({ t: 'dm', id: 'd1', to: 'bobby', text: 'hello from the browser' });
    const got = await b.waitFor('dm_msg');
    expect(got['msg']).toMatchObject({ from: 'alice', to: 'bobby', text: 'hello from the browser' });
    const stranger = await keyed(relay.url, 'carol');
    stranger.send({ t: 'dm', id: 's1', to: 'bobby', text: 'hi' });
    stranger.send({ t: 'nudge', id: 's2', to: 'bobby' });
    expect((await stranger.waitFor('error', (f) => f['id'] === 's1'))['code']).toBe('not_contact');
    expect((await stranger.waitFor('error', (f) => f['id'] === 's2'))['code']).toBe('not_contact');
  });

  it('refuses long, code, link and rate limited text on the server and never writes it to disk', async () => {
    relay = await startTestRelay();
    const [a] = await friends(relay.url);
    a.send({ t: 'dm', id: 'long', to: 'bobby', text: 'ab '.repeat(94) });
    a.send({ t: 'dm', id: 'code', to: 'bobby', text: '```js\nconst a = 1;\n```' });
    a.send({ t: 'dm', id: 'link', to: 'bobby', text: 'claim it at www.example.org' });
    expect((await a.waitFor('error', (f) => f['id'] === 'long'))['code']).toBe('too_long');
    expect((await a.waitFor('error', (f) => f['id'] === 'code'))['code']).toBe('looks_like_code');
    expect((await a.waitFor('error', (f) => f['id'] === 'link'))['code']).toBe('has_link');
    for (let i = 0; i < 6; i++) a.send({ t: 'dm', id: `m${i}`, to: 'bobby', text: `secret note ${i}` });
    await a.waitFor('error', (f) => f['code'] === 'rate_limited');
    for (const raw of open.splice(0)) raw.ws.terminate();
    await relay.close();
    const files = readdirSync(relay.dataDir, { recursive: true }).map(String);
    const disk = files.map((f) => readFileSync(join(relay!.dataDir, f), 'utf8')).join('\n');
    expect(disk).toContain('alice');
    expect(disk).not.toContain('secret note');
  });

  it('streams live directory updates across connected clients over WebSocket', async () => {
    relay = await startTestRelay();
    const a = await keyed(relay.url, 'alice');
    const b = await Raw.keyed(relay.url, 'bobby', { searchable: true, allowNudges: true });
    open.push(b);
    const dirFrame = await a.waitFor('directory', (f) => (f['users'] as { handle: string }[]).some((u) => u.handle === 'bobby'));
    expect((dirFrame['users'] as { handle: string }[]).map((u) => u.handle)).toEqual(['bobby']);
    b.ws.close();
    await a.waitFor('directory', (f) => (f['users'] as unknown[]).length === 0);
  });
});

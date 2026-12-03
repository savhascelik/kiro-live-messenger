import { describe, expect, it } from 'vitest';
import { generateIdentity } from '@kiro-live-messenger/net-client';
import { IDENTITY_KEY, SecretIdentityStore } from '../src/net/secretIdentityStore';
import { silentLog } from './helpers';

function secrets() {
  const data = new Map<string, string>();
  return {
    data,
    get: async (k: string) => data.get(k),
    store: async (k: string, v: string) => void data.set(k, v),
    delete: async (k: string) => void data.delete(k),
  };
}

describe('SecretIdentityStore', () => {
  it('round-trips an identity under the secret key', async () => {
    const s = secrets();
    const store = new SecretIdentityStore(s, silentLog);
    expect(await store.load()).toBeNull();
    const id = generateIdentity();
    await store.save(id);
    expect([...s.data.keys()]).toEqual([IDENTITY_KEY]);
    expect(await store.load()).toEqual(id);
    await store.clear();
    expect(await store.load()).toBeNull();
  });

  it('treats invalid content as missing', async () => {
    const s = secrets();
    s.data.set(IDENTITY_KEY, '{"publicKey":1}');
    expect(await new SecretIdentityStore(s, silentLog).load()).toBeNull();
    s.data.set(IDENTITY_KEY, 'not json');
    expect(await new SecretIdentityStore(s, silentLog).load()).toBeNull();
  });
});
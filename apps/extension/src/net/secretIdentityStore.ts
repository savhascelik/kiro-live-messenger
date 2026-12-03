import { isStoredIdentity } from '@kiro-live-messenger/net-client';
import type { IdentityStore, StoredIdentity } from '@kiro-live-messenger/net-client';
import type { Logger } from '../log';

export const IDENTITY_KEY = 'kiroLiveMessenger.identity.v1';

export interface SecretsLike {
  get(key: string): PromiseLike<string | undefined>;
  store(key: string, value: string): PromiseLike<void>;
  delete(key: string): PromiseLike<void>;
}

/** Keeps the Ed25519 identity only in SecretStorage. */
export class SecretIdentityStore implements IdentityStore {
  constructor(
    private readonly secrets: SecretsLike,
    private readonly log: Logger,
  ) {}

  async load(): Promise<StoredIdentity | null> {
    const raw = await this.secrets.get(IDENTITY_KEY);
    if (raw === undefined) return null;
    try {
      const parsed: unknown = JSON.parse(raw);
      if (isStoredIdentity(parsed)) return parsed;
    } catch {
      // fall through to the warning
    }
    this.log.warn('identity_invalid');
    return null;
  }

  async save(identity: StoredIdentity): Promise<void> {
    await this.secrets.store(IDENTITY_KEY, JSON.stringify(identity));
  }

  async clear(): Promise<void> {
    await this.secrets.delete(IDENTITY_KEY);
  }
}
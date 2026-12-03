import type { Store, UserRecord } from './types';

export class MemoryStore implements Store {
  protected readonly users = new Map<string, UserRecord>();
  private readonly keys = new Map<string, string>();

  byHandle(handle: string): UserRecord | undefined {
    return this.users.get(handle);
  }

  byKey(publicKey: string): UserRecord | undefined {
    const handle = this.keys.get(publicKey);
    return handle === undefined ? undefined : this.users.get(handle);
  }

  create(record: UserRecord): void {
    this.users.set(record.handle, record);
    this.keys.set(record.publicKey, record.handle);
    this.changed();
  }

  update(handle: string, fn: (record: UserRecord) => void): void {
    const record = this.users.get(handle);
    if (!record) return;
    fn(record);
    this.changed();
  }

  searchable(prefix: string, limit: number): UserRecord[] {
    const out: UserRecord[] = [];
    for (const u of this.users.values()) {
      if (u.searchable && u.handle.startsWith(prefix)) out.push(u);
      if (out.length >= limit) break;
    }
    return out;
  }

  flush(): Promise<void> {
    return Promise.resolve();
  }

  protected changed(): void {
    /* in-memory store has nothing to persist */
  }
}
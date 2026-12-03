import type { IdentityStore, StoredIdentity } from '../src/identity';
import type { SocketLike } from '../src/socket';

export class FakeSocket implements SocketLike {
  sent: Array<Record<string, unknown>> = [];
  closed: number | null = null;
  onopen: (() => void) | null = null;
  onmessage: ((data: string) => void) | null = null;
  onclose: ((code: number) => void) | null = null;
  onerror: (() => void) | null = null;
  send(data: string): void {
    this.sent.push(JSON.parse(data) as Record<string, unknown>);
  }
  close(code = 1000): void {
    this.closed = code;
  }
  receive(frame: unknown): void {
    this.onmessage?.(JSON.stringify(frame));
  }
}

export class MemoryIdentityStore implements IdentityStore {
  saved: StoredIdentity | null = null;
  async load(): Promise<StoredIdentity | null> {
    return this.saved;
  }
  async save(identity: StoredIdentity): Promise<void> {
    this.saved = identity;
  }
}

export class FakeClock {
  t = 0;
  private next = 1;
  private timers = new Map<number, { at: number; fn: () => void }>();
  now = (): number => this.t;
  setTimeout = (fn: () => void, ms: number): unknown => {
    const id = this.next++;
    this.timers.set(id, { at: this.t + ms, fn });
    return id;
  };
  clearTimeout = (h: unknown): void => void this.timers.delete(h as number);
  get pending(): number {
    return this.timers.size;
  }
  advance(ms: number): void {
    const end = this.t + ms;
    for (;;) {
      const due = [...this.timers.entries()].filter(([, v]) => v.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      this.timers.delete(due[0]);
      this.t = Math.max(this.t, due[1].at);
      due[1].fn();
    }
    this.t = end;
  }
}
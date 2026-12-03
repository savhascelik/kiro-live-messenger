export interface BucketConfig {
  capacity: number;
  refillMs: number;
}
export type TakeResult = { ok: true } | { ok: false; retryAfterMs: number };
export type Clock = () => number;

export class TokenBucket {
  private tokens: number;
  private last: number;

  constructor(
    private readonly config: BucketConfig,
    private readonly now: Clock,
  ) {
    this.tokens = config.capacity;
    this.last = now();
  }

  take(): TakeResult {
    const t = this.now();
    const elapsed = Math.max(0, t - this.last);
    this.last = t;
    this.tokens = Math.min(this.config.capacity, this.tokens + elapsed / this.config.refillMs);
    if (this.tokens >= 1) {
      this.tokens -= 1;
      return { ok: true };
    }
    return { ok: false, retryAfterMs: Math.ceil((1 - this.tokens) * this.config.refillMs) };
  }
}

export class CooldownMap {
  private readonly hits = new Map<string, number>();

  constructor(
    private readonly ms: number,
    private readonly now: Clock,
    private readonly maxEntries = 10000,
  ) {}

  /** True while `key` is cooling down; does not record a hit. */
  active(key: string): boolean {
    const prev = this.hits.get(key);
    return prev !== undefined && this.now() - prev < this.ms;
  }
  hit(key: string): TakeResult {
    const t = this.now();
    const prev = this.hits.get(key);
    if (prev !== undefined && t - prev < this.ms) return { ok: false, retryAfterMs: this.ms - (t - prev) };
    if (this.hits.size >= this.maxEntries) this.evict(t);
    this.hits.delete(key);
    this.hits.set(key, t);
    return { ok: true };
  }

  private evict(t: number): void {
    for (const [k, at] of this.hits) if (t - at >= this.ms) this.hits.delete(k);
    while (this.hits.size >= this.maxEntries) {
      const oldest = this.hits.keys().next();
      if (oldest.done) break;
      this.hits.delete(oldest.value);
    }
  }
}
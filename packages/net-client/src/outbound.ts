import {
  CHAT_RATE,
  CONTACT_REQUEST_RATE,
  CooldownMap,
  NUDGE_COOLDOWN_MS,
  SEARCH_RATE,
  TokenBucket,
  isHandle,
  sanitizeChatText,
} from '@kiro-live-messenger/protocol';
import type { NoticeCode } from '@kiro-live-messenger/protocol';

export type Prepared<T> = { ok: true; value: T } | { ok: false; code: NoticeCode; retryAfterMs: number | null };

const SEARCH_PATTERN = /^[a-z0-9_]{2,20}$/;

/** Mirrors the relay limits so the user gets instant feedback. The relay stays the authority. */
export class OutboundGuard {
  private readonly chat: TokenBucket;
  private readonly search: TokenBucket;
  private readonly contact: TokenBucket;
  private readonly nudges: CooldownMap;

  constructor(now: () => number) {
    this.chat = new TokenBucket(CHAT_RATE, now);
    this.search = new TokenBucket(SEARCH_RATE, now);
    this.contact = new TokenBucket(CONTACT_REQUEST_RATE, now);
    this.nudges = new CooldownMap(NUDGE_COOLDOWN_MS, now);
  }

  prepareChat(text: string): Prepared<string> {
    const clean = sanitizeChatText(text);
    if (!clean.ok) return { ok: false, code: clean.reason, retryAfterMs: null };
    const take = this.chat.take();
    if (!take.ok) return { ok: false, code: 'rate_limited', retryAfterMs: take.retryAfterMs };
    return { ok: true, value: clean.text };
  }

  prepareNudge(to: string): Prepared<string> {
    if (!isHandle(to)) return { ok: false, code: 'bad_request', retryAfterMs: null };
    const hit = this.nudges.hit(to);
    if (!hit.ok) return { ok: false, code: 'cooldown', retryAfterMs: hit.retryAfterMs };
    return { ok: true, value: to };
  }

  prepareSearch(query: string): Prepared<string> {
    const q = String(query).trim().replace(/^@/, '').toLowerCase();
    if (!SEARCH_PATTERN.test(q)) return { ok: false, code: 'bad_request', retryAfterMs: null };
    const take = this.search.take();
    if (!take.ok) return { ok: false, code: 'rate_limited', retryAfterMs: take.retryAfterMs };
    return { ok: true, value: q };
  }

  prepareContact(handle: string): Prepared<string> {
    const h = String(handle).trim().replace(/^@/, '').toLowerCase();
    if (!isHandle(h)) return { ok: false, code: 'bad_request', retryAfterMs: null };
    const take = this.contact.take();
    if (!take.ok) return { ok: false, code: 'rate_limited', retryAfterMs: take.retryAfterMs };
    return { ok: true, value: h };
  }
}
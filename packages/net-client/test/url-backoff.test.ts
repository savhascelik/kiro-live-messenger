import { describe, expect, it } from 'vitest';
import { backoffDelay } from '../src/backoff';
import { validateServerUrl } from '../src/url';

describe('validateServerUrl', () => {
  it('accepts wss and local ws only', () => {
    expect(validateServerUrl('wss://livemessenger.flownie.com/ws').ok).toBe(true);
    expect(validateServerUrl('ws://localhost:8080/ws').ok).toBe(true);
    expect(validateServerUrl('ws://127.0.0.1:1/ws').ok).toBe(true);
  });
  it('rejects everything else', () => {
    for (const u of ['ws://example.com/ws', 'https://x.com', 'http://localhost', 'nonsense', '', 'wss://u:p@x.com/ws', 'ws://localhost.evil.com/ws']) {
      expect(validateServerUrl(u).ok).toBe(false);
    }
  });
});

describe('backoffDelay', () => {
  it('doubles up to 60 s with jitter', () => {
    expect(backoffDelay(0, () => 1)).toBe(1000);
    expect(backoffDelay(0, () => 0)).toBe(500);
    expect(backoffDelay(3, () => 1)).toBe(8000);
    expect(backoffDelay(20, () => 1)).toBe(60000);
    expect(backoffDelay(20, () => 0)).toBe(30000);
  });
});
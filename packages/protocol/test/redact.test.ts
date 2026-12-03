import { describe, expect, it } from 'vitest';
import { redactForStream, redactPaths, redactSecrets } from '../src';

describe('redactSecrets', () => {
  it.each([
    'AKIAABCDEFGHIJKLMNOP',
    'ghp_' + 'a'.repeat(36),
    'github_pat_' + 'A1'.repeat(15),
    'sk-abcdefghijklmnopqrstuvwx',
    'xoxb-1234567890-abc',
    'AIza' + 'a'.repeat(35),
    'eyJhbGciOiJIUzI1.eyJzdWIiOiIxMjM0.abcdefghijkl',
    'a'.repeat(40),
    'Zm9v'.repeat(14),
    '-----BEGIN RSA PRIVATE KEY-----\nabc\n-----END RSA PRIVATE KEY-----',
  ])('masks %s', (s) => {
    expect(redactSecrets(`x ${s} y`)).toContain('[redacted]');
  });
  it('keeps the key name for keyed secrets', () => {
    expect(redactSecrets('Password: hunter2 ok')).toBe('Password: [redacted] ok');
    expect(redactSecrets('api_key=abc')).toBe('api_key=[redacted]');
  });
  it('leaves ordinary text alone', () => {
    expect(redactSecrets('plain words 123')).toBe('plain words 123');
  });
});

describe('redactPaths', () => {
  it.each([
    ['open C:\\Users\\me\\a.ts now', 'open [path] now'],
    ['open c:/dev/x', 'open [path]'],
    ['\\\\host\\share\\file', '[path]'],
    ['see file:///tmp/a b', 'see [path] b'],
    ['in /home/me/proj ok', 'in [path] ok'],
    ['(/usr/bin/node)', '([path])'],
    ['at ~/code/app.ts', 'at [path]'],
  ])('%s', (input, out) => {
    expect(redactPaths(input)).toBe(out);
  });
  it('keeps urls and short slashes', () => {
    expect(redactPaths('see https://a.b/c/d and 1/2/3 and /x')).toBe('see https://a.b/c/d and 1/2/3 and /x');
  });
});

describe('redactForStream', () => {
  it('caps at 500 code points', () => {
    const r = redactForStream('\u{1F600}'.repeat(600));
    expect(r.failed).toBe(false);
    expect([...(r.text ?? '')].length).toBe(500);
    expect(r.text?.endsWith('\u2026')).toBe(true);
  });
  it('redacts and reports failure instead of throwing', () => {
    expect(redactForStream('token=abc').text).toBe('token=[redacted]');
    const bad = { toString: () => { throw new Error('x'); } } as unknown as string;
    expect(redactForStream(bad)).toEqual({ text: null, failed: true });
  });
});
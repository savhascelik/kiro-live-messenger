import { describe, expect, it } from 'vitest';
import {
  codePointLength, isReservedHandle, looksLikeCode, normalizeHandle, sanitizeChatText, sanitizePersonalMessage,
} from '../src';

describe('sanitizeChatText', () => {
  it('limits at 280 code points', () => {
    expect(sanitizeChatText('\u{1F600}'.repeat(281))).toEqual({ ok: false, reason: 'too_long' });
    expect(sanitizeChatText('\u{1F600}'.repeat(280)).ok).toBe(true);
  });
  it('redacts absolute paths', () => {
    const r = sanitizeChatText('see C:\\Users\\me\\secret.ts');
    expect(r.ok && r.text).toContain('[path]');
    expect(r.ok && r.text).not.toContain('Users');
  });
  it('rejects code', () => {
    expect(sanitizeChatText('```js\nconst a = 1;\n```')).toEqual({ ok: false, reason: 'looks_like_code' });
    expect(sanitizeChatText("import x from 'y'")).toEqual({ ok: false, reason: 'looks_like_code' });
  });
  it('redacts secrets', () => {
    const r = sanitizeChatText('key sk-abcdefghijklmnopqrstuvwx');
    expect(r.ok && r.text).toContain('[redacted]');
  });
  it.each([[''], ['   \n '], ['\u202E\u200B']])('rejects empty %j', (s) => {
    expect(sanitizeChatText(s)).toEqual({ ok: false, reason: 'empty' });
  });
  it('strips control and bidi characters, normalizes and collapses', () => {
    const r = sanitizeChatText('a\u202Eb\u0007\r\n\r\n\r\n\r\nc \e\u0301');
    expect(r).toEqual({ ok: true, text: 'ab\n\nc \u00e9' });
  });
  it('rejects more than 6 lines', () => {
    expect(sanitizeChatText('a\nb\nc\nd\ne\nf\ng')).toEqual({ ok: false, reason: 'too_long' });
  });
  it('never throws on odd input', () => {
    expect(() => sanitizeChatText(undefined as unknown as string)).not.toThrow();
  });
});

describe('links and protocol schemes', () => {
  it.each([
    'go to http://x.test/login', 'HTTPS://bank.example', 'www.example.org', 'see example.com', 'bit.ly',
    'javascript:alert(1)', 'data:text/html,hi', 'vscode://ext/install', 'command:workbench.action.quit',
    'file:///etc/passwd', 'kiro://open', 'mailto:a@b.c', 'evil.example/login', 'host.example:8080/x', '10.0.0.1',
    'login-help\uFF0Ecom', '\uFF48\uFF54\uFF54\uFF50\uFF53://x', 'example [.] com', 'example dot com', 'ms-settings:privacy',
  ])('refuses %j in chat and personal messages', (text) => {
    expect(sanitizeChatText(text)).toEqual({ ok: false, reason: 'has_link' });
    expect(sanitizePersonalMessage(text)).toEqual({ ok: false, reason: 'has_link' });
  });
  it.each(['waiting on Node.js tests', 'data: almost done', 'ratio 3.5 to 1', 'lunch at 12:30', 'e.g. later', 'v1.2.3 shipped'])(
    'keeps prose %j',
    (text) => expect(sanitizeChatText(text).ok).toBe(true),
  );
});
describe('sanitizePersonalMessage', () => {
  it('flattens newlines and allows empty', () => {
    expect(sanitizePersonalMessage('a\nb')).toEqual({ ok: true, text: 'a b' });
    expect(sanitizePersonalMessage('  ')).toEqual({ ok: true, text: '' });
  });
  it('limits at 80 code points', () => {
    expect(sanitizePersonalMessage('\u00e9'.repeat(80)).ok).toBe(true);
    expect(sanitizePersonalMessage('\u00e9'.repeat(81))).toEqual({ ok: false, reason: 'too_long' });
  });
});

describe('looksLikeCode', () => {
  it('detects multi-line code and ignores prose', () => {
    expect(looksLikeCode('function a() {\n  return 1;\n}')).toBe(true);
    expect(looksLikeCode('hello\nhow are you\nfine thanks')).toBe(false);
    expect(looksLikeCode('one\ntwo')).toBe(false);
  });
});

describe('handles', () => {
  it.each([
    ['@Alice_1', 'alice_1'], [' bob_22 ', 'bob_22'], ['ab', null], ['admin', null], ['@@abc', null],
    ['guest_1234', null], ['has space', null], ['x'.repeat(21), null], ['caf\u00e9x', null],
  ])('normalizeHandle(%j)', (input, out) => {
    expect(normalizeHandle(input)).toBe(out);
  });
  it('flags reserved handles', () => {
    expect(isReservedHandle('kiro')).toBe(true);
    expect(isReservedHandle('guest_abcd')).toBe(true);
    expect(isReservedHandle('alice')).toBe(false);
  });
  it('counts code points', () => {
    expect(codePointLength('a\u{1F600}')).toBe(2);
  });
});
import { GUEST_PREFIX, HANDLE_PATTERN, MAX_CHAT_CHARS, MAX_CHAT_LINES, MAX_PERSONAL_MESSAGE_CHARS, RESERVED_HANDLES } from './limits';
import { containsLink } from './links';
import { redactPaths, redactSecrets } from './redact';

export type SanitizeFail = 'empty' | 'too_long' | 'looks_like_code' | 'has_link';
export type SanitizeResult = { ok: true; text: string } | { ok: false; reason: SanitizeFail };

const STRIP = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g;
const CODE_LINE = /(?:[;{}]$|^(?:import|export|const|let|var|function|def|class|#include|using|package|public|private)\b)/;
const CODE_SINGLE = /^\s*(?:import\s.+\sfrom\s|#include\s|using\s+[A-Z][\w.]*;)/;

export function codePointLength(s: string): number {
  return [...s].length;
}

export function looksLikeCode(text: string): boolean {
  if (text.includes('```')) return true;
  const lines = text.split('\n').map((l) => l.trim()).filter((l) => l !== '');
  if (lines.length === 1) return CODE_SINGLE.test(lines[0] ?? '');
  if (lines.length < 3) return false;
  return lines.filter((l) => CODE_LINE.test(l)).length * 2 >= lines.length;
}

function clean(input: string, singleLine: boolean): string {
  let t = String(input).normalize('NFC').replace(/\r\n?/g, '\n').replace(/\t/g, ' ');
  t = t.replace(STRIP, '');
  if (singleLine) return t.replace(/\n+/g, ' ').replace(/ {2,}/g, ' ').trim();
  t = t.replace(/\n{3,}/g, '\n\n').replace(/[ ]+$/gm, '');
  return t.trim();
}

function finish(text: string, maxChars: number, maxLines: number, emptyOk: boolean): SanitizeResult {
  if (text === '') return emptyOk ? { ok: true, text } : { ok: false, reason: 'empty' };
  if (containsLink(text)) return { ok: false, reason: 'has_link' };
  if (containsLink(text)) return { ok: false, reason: 'has_link' };
  if (looksLikeCode(text)) return { ok: false, reason: 'looks_like_code' };
  const safe = redactPaths(redactSecrets(text));
  if (safe.split('\n').length > maxLines || codePointLength(safe) > maxChars) return { ok: false, reason: 'too_long' };
  return { ok: true, text: safe };
}

export function sanitizeChatText(input: string): SanitizeResult {
  try {
    return finish(clean(input, false), MAX_CHAT_CHARS, MAX_CHAT_LINES, false);
  } catch {
    return { ok: false, reason: 'empty' };
  }
}

export function sanitizePersonalMessage(input: string): SanitizeResult {
  try {
    return finish(clean(input, true), MAX_PERSONAL_MESSAGE_CHARS, 1, true);
  } catch {
    return { ok: false, reason: 'empty' };
  }
}

export function isReservedHandle(handle: string): boolean {
  return RESERVED_HANDLES.includes(handle) || handle.startsWith(GUEST_PREFIX);
}

export function normalizeHandle(input: string): string | null {
  if (typeof input !== 'string') return null;
  const t = input.trim();
  const h = (t.startsWith('@') ? t.slice(1) : t).toLowerCase();
  return HANDLE_PATTERN.test(h) && !isReservedHandle(h) ? h : null;
}
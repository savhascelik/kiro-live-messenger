import { MAX_STREAM_PROMPT_CHARS } from './limits';

const SECRET_PATTERNS: readonly RegExp[] = [
  /AKIA[0-9A-Z]{16}/g,
  /gh[pousr]_[A-Za-z0-9]{36,}/g,
  /github_pat_[A-Za-z0-9_]{20,}/g,
  /sk-[A-Za-z0-9_-]{20,}/g,
  /xox[abprs]-[A-Za-z0-9-]{10,}/g,
  /AIza[0-9A-Za-z_-]{35}/g,
  /eyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{10,}/g,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
  /\b[0-9a-fA-F]{40,}\b/g,
  /[A-Za-z0-9+/_-]{48,}={0,2}/g,
];
const KEYED_SECRET = /\b(password|passwd|pwd|secret|token|api[_-]?key)(\s*[:=]\s*)\S+/gi;

const PATH_PATTERNS: readonly [RegExp, string][] = [
  [/\b[A-Za-z]:[\\/][^\s"'<>|]*/g, '[path]'],
  [/\\\\[^\s\\]+\\[^\s"'<>|]*/g, '[path]'],
  [/file:\/\/\S+/gi, '[path]'],
  [/(^|[\s("'])(?:\/[^\s/"'<>|()]+){2,}\/?/g, '$1[path]'],
  [/(^|[\s("'])~\/\S+/g, '$1[path]'],
];

export function redactSecrets(text: string): string {
  try {
    let out = text.replace(KEYED_SECRET, '$1$2[redacted]');
    for (const re of SECRET_PATTERNS) out = out.replace(re, '[redacted]');
    return out;
  } catch {
    return text;
  }
}

export function redactPaths(text: string): string {
  try {
    let out = text;
    for (const [re, to] of PATH_PATTERNS) out = out.replace(re, to);
    return out;
  } catch {
    return text;
  }
}

export function redactForStream(text: string): { text: string | null; failed: boolean } {
  try {
    const clean = redactSecrets(String(text));
    const points = [...clean];
    const cut = points.length > MAX_STREAM_PROMPT_CHARS ? points.slice(0, MAX_STREAM_PROMPT_CHARS - 1).join('') + '…' : clean;
    return { text: cut, failed: false };
  } catch {
    return { text: null, failed: true };
  }
}
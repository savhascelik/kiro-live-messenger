import { scanLines } from './pattern-rule.mjs';

export const rule = 'webview-no-remote';
const PATTERNS = [
  [/https?:\/\//, 'remote http(s) URL in webview code'],
  [/wss?:\/\//, 'WebSocket URL in webview code'],
  [/new\s+WebSocket/, 'WebSocket belongs in the Extension Host'],
  [/\bfetch\s*\(/, 'fetch() in webview code'],
  [/XMLHttpRequest/, 'XMLHttpRequest in webview code'],
  [/\binnerHTML\b/, 'innerHTML in webview code'],
  [/dangerouslySetInnerHTML/, 'dangerouslySetInnerHTML in webview code'],
];

export function check(rel, text) {
  return rel.startsWith('packages/ui/src/') ? scanLines(rel, text, rule, PATTERNS) : [];
}
import { scanLines } from './pattern-rule.mjs';

export const rule = 'net-privacy';
const WORDS = ['prompt', 'toolName', 'filePath', 'cwd', 'tool_input', 'tool_response'];
const PATTERNS = [
  [/@kiro-live-messenger\/crew-core/, 'network code must not import crew-core'],
  ...WORDS.map((w) => [new RegExp(`\\b${w}\\b`), `network code must not touch "${w}"`]),
];

export function check(rel, text) {
  const inScope = rel.startsWith('packages/net-client/src/') || rel.startsWith('apps/relay/src/');
  return inScope ? scanLines(rel, text, rule, PATTERNS) : [];
}
const EXT = /\.(ts|tsx|mjs|cjs|js|css|html)$/;
export const MAX_LINES = 250;

export const rule = 'max-lines';

export function check(rel, text) {
  if (!EXT.test(rel)) return [];
  const body = text.endsWith('\n') ? text.slice(0, -1) : text;
  const lines = body === '' ? 0 : body.split('\n').length;
  return lines >= MAX_LINES
    ? [{ file: rel, line: 1, rule, message: `${lines} lines, the limit is under ${MAX_LINES}` }]
    : [];
}
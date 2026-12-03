export const rule = 'no-bom';

export function check(rel, text) {
  return text.charCodeAt(0) === 0xfeff ? [{ file: rel, line: 1, rule, message: 'file starts with a UTF-8 BOM' }] : [];
}
export const rule = 'gitignore-kiro';

// Only scratch output that IDE-wide tools may drop into .kiro/episodes/ may be ignored; .kiro itself stays tracked.
const ALLOWED = new Set(['.kiro/episodes/', '/.kiro/episodes/']);

export function check(rel, text) {
  if (rel !== '.gitignore') return [];
  const found = [];
  text.split('\n').forEach((line, i) => {
    const entry = line.trim();
    if (/^\/?\.kiro/.test(entry) && !ALLOWED.has(entry)) found.push({ file: rel, line: i + 1, rule, message: '.kiro must stay tracked' });
  });
  return found;
}

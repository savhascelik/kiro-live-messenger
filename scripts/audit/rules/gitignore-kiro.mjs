export const rule = 'gitignore-kiro';

export function check(rel, text) {
  if (rel !== '.gitignore') return [];
  const found = [];
  text.split('\n').forEach((line, i) => {
    if (/^\/?\.kiro/.test(line.trim())) found.push({ file: rel, line: i + 1, rule, message: '.kiro must stay tracked' });
  });
  return found;
}
export const rule = 'gitignore-kiro';

// Official Kiroween rule: never list /.kiro or any sub-folder in .gitignore.
export function check(rel, text) {
  if (rel !== '.gitignore') return [];
  const found = [];
  text.split('\n').forEach((line, i) => {
    const entry = line.trim();
    if (/^\/?\.kiro(\/|$|\*)/.test(entry)) found.push({ file: rel, line: i + 1, rule, message: '.kiro must stay tracked' });
  });
  return found;
}

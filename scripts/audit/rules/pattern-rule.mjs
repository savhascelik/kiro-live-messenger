/** Builds a check() that reports each line matching any pattern. */
export function scanLines(rel, text, rule, patterns, filter = () => true) {
  const found = [];
  text.split('\n').forEach((line, i) => {
    for (const [re, message] of patterns) {
      if (re.test(line) && filter(line, re)) found.push({ file: rel, line: i + 1, rule, message });
    }
  });
  return found;
}
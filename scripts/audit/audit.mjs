import { listFiles, readText } from './files.mjs';
import { rules } from './rules/index.mjs';

/** Runs every rule over the repo. Returns the list of violations. */
export function runAudit(root) {
  const violations = [];
  for (const rel of listFiles(root)) {
    let buf;
    try {
      buf = readText(root, rel);
    } catch (error) {
      if (error?.code === 'ENOENT') continue; // deleted but still listed
      violations.push({ file: rel, line: 1, rule: 'read-error', message: String(error?.message ?? error) });
      continue;
    }
    const bom = buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf;
    const text = (bom ? '\ufeff' : '') + buf.toString('utf8').replace(/^\ufeff/, '');
    for (const r of rules) violations.push(...r.check(rel, text));
  }
  return violations;
}
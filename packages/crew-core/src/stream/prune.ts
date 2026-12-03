import fs from 'node:fs';
import path from 'node:path';

const DAY_MS = 24 * 60 * 60 * 1000;

export function pruneStream(
  streamDir: string,
  now: number,
  opts: { maxAgeMs?: number; maxFiles?: number } = {},
): { deleted: number } {
  const maxAgeMs = opts.maxAgeMs ?? 7 * DAY_MS;
  const maxFiles = opts.maxFiles ?? 200;
  let names: string[];
  try {
    names = fs.readdirSync(streamDir).filter((n) => n.endsWith('.jsonl'));
  } catch {
    return { deleted: 0 };
  }
  const files: { file: string; mtimeMs: number }[] = [];
  for (const name of names) {
    const file = path.join(streamDir, name);
    try {
      files.push({ file, mtimeMs: fs.statSync(file).mtimeMs });
    } catch {
      // another window may have removed it
    }
  }
  files.sort((a, b) => b.mtimeMs - a.mtimeMs);
  let deleted = 0;
  files.forEach((entry, index) => {
    if (now - entry.mtimeMs <= maxAgeMs && index < maxFiles) return;
    try {
      fs.rmSync(entry.file);
      deleted++;
    } catch {
      // counted as not deleted
    }
  });
  return { deleted };
}

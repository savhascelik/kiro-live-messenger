import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Writes a small file so readers in other Kiro windows never see half of it: write a unique
 * temp file next to the target, then rename over it. On Windows the rename can fail with
 * EPERM/EBUSY while another window has the target open; then it falls back to a direct write.
 * Returns false instead of throwing.
 */
export function writeFileAtomic(file: string, text: string): boolean {
  const tmp = `${file}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(tmp, text, 'utf8');
    try {
      fs.renameSync(tmp, file);
      return true;
    } catch {
      fs.writeFileSync(file, text, 'utf8');
      return true;
    }
  } catch {
    return false;
  } finally {
    try {
      fs.rmSync(tmp, { force: true });
    } catch {
      /* already renamed or never written */
    }
  }
}

/** Deletes leftover `*.tmp` files older than `maxAgeMs` (from a window that crashed mid-write). */
export function pruneTempFiles(dir: string, now: number, maxAgeMs: number): void {
  let names: string[];
  try {
    names = fs.readdirSync(dir);
  } catch {
    return;
  }
  for (const name of names) {
    if (!name.endsWith('.tmp')) continue;
    const file = path.join(dir, name);
    try {
      if (now - fs.statSync(file).mtimeMs > maxAgeMs) fs.rmSync(file, { force: true });
    } catch {
      /* gone already */
    }
  }
}

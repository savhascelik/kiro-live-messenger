import { createHash, randomBytes } from 'node:crypto';

export type Level = 'info' | 'warn' | 'error';
export type Fields = Record<string, string | number | boolean | null>;
export interface Logger {
  log(level: Level, event: string, fields?: Fields): void;
  ipHash(ip: string): string;
}

const RANK: Record<Level, number> = { info: 0, warn: 1, error: 2 };

/** JSON line logger. Callers pass event names and counters only, never message text or raw IPs. */
export function createLogger(min: Level, write: (line: string) => void = (l) => process.stdout.write(l)): Logger {
  const salt = randomBytes(16);
  return {
    log(level, event, fields = {}) {
      if (RANK[level] < RANK[min]) return;
      write(`${JSON.stringify({ t: Date.now(), lvl: level, ev: event, ...fields })}\n`);
    },
    ipHash: (ip) => createHash('sha256').update(salt).update(ip).digest('hex').slice(0, 8),
  };
}
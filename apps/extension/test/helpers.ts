import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, vi } from 'vitest';
import type { Logger } from '../src/log';

export const silentLog: Logger = { info: () => undefined, warn: () => undefined, error: () => undefined };

/** Gives each test a temp home directory and makes os.homedir() return it. */
export function useTempHome(): { home: () => string } {
  let dir = '';
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'klm-ext-'));
    vi.spyOn(os, 'homedir').mockReturnValue(dir);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  return { home: () => dir };
}

export function memento(initial: Record<string, unknown> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    get: (k: string) => data.get(k),
    update: async (k: string, v: unknown) => void data.set(k, v),
  };
}
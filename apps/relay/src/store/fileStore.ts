import { mkdirSync, readFileSync, renameSync } from 'node:fs';
import { rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Logger } from '../log';
import { MemoryStore } from './memoryStore';
import { isUserRecord } from './types';
import type { UserRecord } from './types';

const DEBOUNCE_MS = 1000;

/** Memory store plus atomic, debounced persistence to users.json. Only handles, keys, prefs and relations are saved. */
export class FileStore extends MemoryStore {
  private readonly file: string;
  private timer: NodeJS.Timeout | null = null;
  private dirty = false;
  private writing: Promise<void> = Promise.resolve();

  constructor(
    dir: string,
    private readonly logger: Logger,
  ) {
    super();
    mkdirSync(dir, { recursive: true });
    this.file = join(dir, 'users.json');
    this.load();
  }

  override async flush(): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    await this.write();
  }

  protected override changed(): void {
    this.dirty = true;
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.write();
    }, DEBOUNCE_MS);
    this.timer.unref();
  }

  private load(): void {
    let text: string;
    try {
      text = readFileSync(this.file, 'utf8');
    } catch {
      return;
    }
    try {
      const data = JSON.parse(text) as { v?: unknown; users?: unknown };
      if (data.v !== 1 || !Array.isArray(data.users) || !data.users.every(isUserRecord)) throw new Error('shape');
      for (const u of data.users as UserRecord[]) super.create(u);
    } catch {
      this.logger.log('error', 'store_corrupt');
      try {
        renameSync(this.file, `${this.file}.corrupt-${Date.now()}`);
      } catch {
        /* keep going with an empty store */
      }
    }
  }

  private write(): Promise<void> {
    this.writing = this.writing.then(async () => {
      if (!this.dirty) return;
      this.dirty = false;
      const tmp = `${this.file}.tmp`;
      try {
        await writeFile(tmp, JSON.stringify({ v: 1, users: [...this.users.values()] }), 'utf8');
        await rename(tmp, this.file);
      } catch {
        this.dirty = true;
        this.logger.log('warn', 'store_write_failed');
      }
    });
    return this.writing;
  }
}
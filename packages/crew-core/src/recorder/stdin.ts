const MAX_BYTES = 8 * 1024 * 1024;

interface StdinLike {
  on(event: string, listener: (...args: never[]) => void): unknown;
  destroy?: () => unknown;
}

export function readStdin(timeoutMs: number, input: StdinLike = process.stdin): Promise<string | null> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let done = false;
    const finish = (value: string | null): void => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(value);
    };
    const timer = setTimeout(() => {
      try {
        input.destroy?.();
      } catch {
        // ignore
      }
      finish(null);
    }, timeoutMs);
    input.on('data', (chunk: Buffer | string) => {
      const buf = typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk;
      size += buf.length;
      if (size > MAX_BYTES) {
        try {
          input.destroy?.();
        } catch {
          // ignore
        }
        finish(null);
        return;
      }
      chunks.push(buf);
    });
    input.on('end', () => finish(Buffer.concat(chunks).toString('utf8')));
    input.on('error', () => finish(null));
  });
}

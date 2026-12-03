import { execFile } from 'node:child_process';
import type { CommandRunner } from '@kiro-live-messenger/crew-core';

export const nodeRunner: CommandRunner = (cmd, args, timeoutMs) =>
  new Promise((resolve) => {
    try {
      execFile(cmd, args, { timeout: timeoutMs, windowsHide: true }, (err, stdout) => {
        resolve(err ? null : String(stdout));
      });
    } catch {
      resolve(null);
    }
  });
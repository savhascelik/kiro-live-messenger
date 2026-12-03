import { spawn } from 'node:child_process';

/** Starts a Node script detached with no output. Returns false instead of throwing. */
export function spawnDetached(scriptPath, args = [], cwd = process.cwd()) {
  try {
    const child = spawn(process.execPath, [scriptPath, ...args], {
      cwd,
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    });
    child.on('error', () => {});
    child.unref();
    return true;
  } catch {
    return false;
  }
}
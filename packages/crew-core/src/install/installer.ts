import fs from 'node:fs';
import { messengerPaths } from '../paths';
import { buildHookConfig } from './hookConfig';

export interface InstallPlan {
  hookFile: string;
  recorder: string;
  streamDir: string;
}
export type InstallResult = { ok: true; paths: InstallPlan } | { ok: false; reason: 'write_failed'; detail: string };
export type RemoveResult =
  | { ok: true; removed: string[]; keptStreamDir: string }
  | { ok: false; reason: 'remove_failed'; detail: string };
export type InstallStatus = 'missing' | 'current' | 'outdated';

function errorCode(err: unknown): string {
  const code = typeof err === 'object' && err !== null ? (err as { code?: unknown }).code : undefined;
  return typeof code === 'string' ? code : 'UNKNOWN';
}

export function planInstall(homeDir: string): InstallPlan {
  const { hookFile, recorder, streamDir } = messengerPaths(homeDir);
  return { hookFile, recorder, streamDir };
}

function writeAtomic(file: string, data: string | Buffer): void {
  const tmp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, file);
}

export function installHook(opts: { homeDir: string; recorderSource: Buffer }): InstallResult {
  const paths = messengerPaths(opts.homeDir);
  try {
    fs.mkdirSync(paths.hooksDir, { recursive: true });
    fs.mkdirSync(paths.appDir, { recursive: true });
    fs.mkdirSync(paths.streamDir, { recursive: true });
    writeAtomic(paths.recorder, opts.recorderSource);
    writeAtomic(paths.hookFile, buildHookConfig(paths.recorder));
    return { ok: true, paths: planInstall(opts.homeDir) };
  } catch (err) {
    return { ok: false, reason: 'write_failed', detail: errorCode(err) };
  }
}

export function removeHook(opts: { homeDir: string }): RemoveResult {
  const paths = messengerPaths(opts.homeDir);
  const removed: string[] = [];
  try {
    for (const file of [paths.hookFile, paths.recorder]) {
      if (fs.existsSync(file)) removed.push(file);
      fs.rmSync(file, { force: true });
    }
    return { ok: true, removed, keptStreamDir: paths.streamDir };
  } catch (err) {
    return { ok: false, reason: 'remove_failed', detail: errorCode(err) };
  }
}

export function getInstallStatus(opts: { homeDir: string; recorderSource: Buffer }): InstallStatus {
  const paths = messengerPaths(opts.homeDir);
  if (!fs.existsSync(paths.hookFile) || !fs.existsSync(paths.recorder)) return 'missing';
  try {
    const sameRecorder = fs.readFileSync(paths.recorder).equals(opts.recorderSource);
    const sameHook = fs.readFileSync(paths.hookFile, 'utf8') === buildHookConfig(paths.recorder);
    return sameRecorder && sameHook ? 'current' : 'outdated';
  } catch {
    return 'outdated';
  }
}

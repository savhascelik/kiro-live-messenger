import path from 'node:path';

export interface MessengerPaths {
  hooksDir: string;
  hookFile: string;
  appDir: string;
  recorder: string;
  streamDir: string;
  windowsDir: string;
  inboxDir: string;
}

export function messengerPaths(homeDir: string): MessengerPaths {
  const kiro = path.join(homeDir, '.kiro');
  const hooksDir = path.join(kiro, 'hooks');
  const appDir = path.join(kiro, 'kiro-live-messenger');
  return {
    hooksDir,
    hookFile: path.join(hooksDir, 'kiro-live-messenger.json'),
    appDir,
    recorder: path.join(appDir, 'recorder.mjs'),
    streamDir: path.join(appDir, 'stream'),
    windowsDir: path.join(appDir, 'windows'),
    inboxDir: path.join(appDir, 'inbox'),
  };
}

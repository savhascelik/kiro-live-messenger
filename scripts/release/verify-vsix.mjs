import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { checkManifest } from './manifest.mjs';
import { listEntries, readEntry } from './zip-read.mjs';
export const vsixPath = join(import.meta.dirname, '..', '..', 'kiro-live-messenger-1.0.0.vsix');
const REQUIRED = [
  'extension.vsixmanifest',
  'extension/package.json',
  'extension/dist/extension.cjs',
  'extension/dist/recorder.mjs',
  'extension/dist/webview/webview.js',
  'extension/dist/webview/webview.css',
  'extension/media/icon.png',
  'extension/media/activitybar.svg',
  'extension/LICENSE.txt',
  'extension/THIRD_PARTY_NOTICES.md',
];
export function verifyVsix(path = vsixPath) {
  if (!existsSync(path)) return [`missing vsix: ${path}`];
  const buf = readFileSync(path);
  const names = listEntries(buf).map((e) => e.name);
  const problems = [];
  for (const name of REQUIRED) {
    if (!names.includes(name) && !(name.endsWith('LICENSE.txt') && names.includes('extension/LICENSE'))) {
      problems.push(`missing entry: ${name}`);
    }
  }
  for (const name of names) {
    if (name.includes('node_modules')) problems.push(`forbidden entry: ${name}`);
    if (name.endsWith('.map')) problems.push(`forbidden entry: ${name}`);
    if (name.startsWith('extension/src/')) problems.push(`forbidden entry: ${name}`);
  }
  const pkg = readEntry(buf, 'extension/package.json');
  if (pkg) problems.push(...checkManifest(JSON.parse(pkg.toString('utf8'))));
  const png = readEntry(buf, 'extension/media/icon.png');
  if (png) {
    const size = `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`;
    if (size !== '128x128') problems.push(`icon.png is ${size}, expected 128x128`);
  }
  return problems;
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const problems = verifyVsix();
  if (problems.length > 0) {
    console.error(`vsix verification failed:\n- ${problems.join('\n- ')}`);
    process.exit(1);
  }
  console.log('vsix verified: manifest fields, icon 128x128, no node_modules, maps or src');
}
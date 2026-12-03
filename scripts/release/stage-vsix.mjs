import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { toShippingManifest } from './manifest.mjs';
const root = join(import.meta.dirname, '..', '..');
const ext = join(root, 'apps', 'extension');
export const stageDir = join(ext, 'dist', 'vsix-stage');
const FILES = [
  [join(ext, 'dist', 'extension.cjs'), 'dist/extension.cjs'],
  [join(ext, 'dist', 'recorder.mjs'), 'dist/recorder.mjs'],
  [join(ext, 'dist', 'webview', 'webview.js'), 'dist/webview/webview.js'],
  [join(ext, 'dist', 'webview', 'webview.css'), 'dist/webview/webview.css'],
  [join(ext, 'media', 'icon.png'), 'media/icon.png'],
  [join(ext, 'media', 'activitybar.svg'), 'media/activitybar.svg'],
  [join(ext, 'README.md'), 'README.md'],
  [join(ext, 'CHANGELOG.md'), 'CHANGELOG.md'],
  [join(root, 'LICENSE'), 'LICENSE'],
  [join(root, 'THIRD_PARTY_NOTICES.md'), 'THIRD_PARTY_NOTICES.md'],
];
export function stageVsix() {
  for (const [src] of FILES) {
    if (!existsSync(src)) {
      console.error(`missing stage input: ${src}`);
      process.exit(1);
    }
  }
  rmSync(stageDir, { recursive: true, force: true });
  for (const [src, rel] of FILES) {
    const dest = join(stageDir, rel);
    mkdirSync(dirname(dest), { recursive: true });
    cpSync(src, dest);
  }
  const dev = JSON.parse(readFileSync(join(ext, 'package.json'), 'utf8'));
  writeFileSync(join(stageDir, 'package.json'), `${JSON.stringify(toShippingManifest(dev), null, 2)}\n`);
  console.log(`staged ${FILES.length + 1} files in ${stageDir}`);
  return stageDir;
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) stageVsix();
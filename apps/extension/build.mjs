import { existsSync } from 'node:fs';
import { bundle, cleanDir, copyDir, copyFile, typecheck } from '../../scripts/build/esbuild-common.mjs';

const inputs = [
  '../../packages/ui/dist/webview/webview.js',
  '../../packages/ui/dist/webview/webview.css',
  '../../packages/crew-core/dist/recorder.mjs',
];
for (const input of inputs) {
  if (!existsSync(input)) {
    console.error(`missing build input: ${input}`);
    process.exit(1);
  }
}

typecheck(import.meta.dirname);
cleanDir('dist');
await bundle({
  metaName: 'extension',
  entryPoints: ['src/extension.ts'],
  outfile: 'dist/extension.cjs',
  platform: 'node',
  format: 'cjs',
  target: 'node20',
  external: ['vscode', 'bufferutil', 'utf-8-validate'],
});
copyDir('../../packages/ui/dist/webview', 'dist/webview');
copyFile('../../packages/crew-core/dist/recorder.mjs', 'dist/recorder.mjs');
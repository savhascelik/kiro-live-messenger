import { bundle, cleanDir, typecheck } from '../../scripts/build/esbuild-common.mjs';

typecheck(import.meta.dirname);
cleanDir('dist');
await bundle({
  metaName: 'webview',
  entryPoints: ['src/webview/main.tsx'],
  outfile: 'dist/webview/webview.js',
  platform: 'browser',
  format: 'esm',
  target: 'es2022',
  jsx: 'automatic',
  minify: true,
  define: { 'process.env.NODE_ENV': '"production"' },
});

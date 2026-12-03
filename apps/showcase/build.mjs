import { bundle, cleanDir, copyFile, typecheck } from '../../scripts/build/esbuild-common.mjs';

typecheck(import.meta.dirname);
cleanDir('dist');
await bundle({
  metaName: 'showcase',
  entryPoints: ['src/main.tsx'],
  outfile: 'dist/showcase.js',
  platform: 'browser',
  format: 'esm',
  target: 'es2022',
  jsx: 'automatic',
  minify: true,
  define: { 'process.env.NODE_ENV': '"production"' },
});
copyFile('src/index.html', 'dist/index.html');
copyFile('src/favicon.svg', 'dist/favicon.svg');

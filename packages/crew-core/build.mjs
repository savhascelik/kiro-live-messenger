import { bundle, typecheck } from '../../scripts/build/esbuild-common.mjs';

typecheck(import.meta.dirname);

await bundle({
  metaName: 'recorder',
  entryPoints: ['src/recorder/main.ts'],
  outfile: 'dist/recorder.mjs',
  platform: 'node',
  format: 'esm',
  target: 'node20',
  minify: false,
  sourcemap: false,
  banner: { js: '// Kiro Live Messenger recorder. Prints nothing, always exits 0.' },
});

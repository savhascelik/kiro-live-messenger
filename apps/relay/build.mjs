import { bundle, typecheck } from '../../scripts/build/esbuild-common.mjs';

typecheck(import.meta.dirname);
await bundle({
  entryPoints: ['src/main.ts'],
  outfile: 'dist/server.cjs',
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  external: ['bufferutil', 'utf-8-validate'],
  metaName: 'relay',
});
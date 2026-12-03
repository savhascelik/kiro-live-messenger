import { build } from 'esbuild';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const fail = (message) => {
  console.error(message);
  process.exit(1);
};

export function cleanDir(dir) {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
}

export function copyDir(src, dest) {
  if (!existsSync(src)) fail(`missing build input: ${src}`);
  cpSync(src, dest, { recursive: true });
}

export function copyFile(src, dest) {
  if (!existsSync(src)) fail(`missing build input: ${src}`);
  mkdirSync(dirname(dest), { recursive: true });
  cpSync(src, dest);
}

export async function bundle(opts) {
  const { metaName, metaDir = 'dist', ...esbuildOpts } = opts;
  const production = process.env.NODE_ENV === 'production';
  try {
    const result = await build({
      bundle: true,
      sourcemap: production ? false : 'linked',
      minify: production,
      logLevel: 'warning',
      charset: 'utf8',
      legalComments: 'none',
      metafile: true,
      ...esbuildOpts,
    });
    mkdirSync(metaDir, { recursive: true });
    writeFileSync(join(metaDir, `meta-${metaName}.json`), JSON.stringify(result.metafile));
    return result;
  } catch {
    process.exit(1);
  }
}

export function typecheck(cwd) {
  const tsc = join(import.meta.dirname, '..', '..', 'node_modules', 'typescript', 'bin', 'tsc');
  const run = spawnSync(process.execPath, [tsc, '-p', 'tsconfig.json', '--noEmit'], {
    cwd,
    stdio: 'inherit',
  });
  if (run.status !== 0) process.exit(run.status ?? 1);
}
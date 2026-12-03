import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
const root = join(import.meta.dirname, '..', '..');
console.log('production build: npm run build (NODE_ENV=production)');
const run = spawnSync('npm run build', {
  cwd: root,
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, NODE_ENV: 'production' },
});
process.exit(run.status ?? 1);
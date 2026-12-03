import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
const root = join(import.meta.dirname, '..', '..');
const NAME = 'klm-smoke';
const IMAGE = 'kiro-live-messenger-relay:1.0.0';
const docker = (args, shell = false) =>
  spawnSync('docker', args, { cwd: root, encoding: 'utf8', shell, stdio: ['ignore', 'pipe', 'pipe'] });
const info = docker(['info']);
if (info.status !== 0) {
  console.log(`docker daemon unavailable: ${(info.stderr || '').trim().split('\n')[0]}`);
  const check = spawnSync('docker', ['build', '--check', '-f', 'apps/relay/Dockerfile', '.'], { cwd: root, stdio: 'inherit' });
  console.log('docker daemon unavailable, Dockerfile checked');
  process.exit(check.status ?? 1);
}
console.log('docker build (npm run docker:build)');
const build = spawnSync('npm run docker:build', { cwd: root, stdio: 'inherit', shell: true });
if (build.status !== 0) process.exit(build.status ?? 1);
docker(['rm', '-f', NAME]);
const run = docker(['run', '-d', '--rm', '-p', '18080:8080', '--name', NAME, IMAGE]);
if (run.status !== 0) {
  console.error(run.stderr);
  process.exit(1);
}
let ok = false;
try {
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline && !ok) {
    try {
      const res = await fetch('http://127.0.0.1:18080/healthz');
      ok = res.status === 200;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  console.log(`GET /healthz -> ${ok ? 200 : 'no 200 within 20 s'}`);
  if (ok) {
    const page = await fetch('http://127.0.0.1:18080/');
    console.log(`GET / -> ${page.status}`);
    ok = page.status === 200;
  }
} finally {
  docker(['stop', NAME]);
}
process.exit(ok ? 0 : 1);
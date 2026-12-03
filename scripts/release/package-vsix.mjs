import { createVSIX } from '@vscode/vsce';
import { stageVsix } from './stage-vsix.mjs';
import { verifyVsix, vsixPath } from './verify-vsix.mjs';
try {
  const cwd = stageVsix();
  await createVSIX({ cwd, packagePath: vsixPath, dependencies: false });
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
const problems = verifyVsix();
if (problems.length > 0) {
  console.error(`vsix verification failed:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log(`packaged ${vsixPath}`);
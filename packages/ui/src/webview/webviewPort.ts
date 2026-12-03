import { createDemoEngine } from '../demo/engine';
import type { DemoEngineDeps } from '../demo/engine';
import { withDemo } from '../demo/withDemo';
import type { HostPort } from '../port';
import { createVsCodePort } from './vscodePort';
import type { MessageTarget, VsCodeApiLike } from './vscodePort';

const realTimers: DemoEngineDeps = {
  schedule: (fn, ms) => {
    const handle = setTimeout(fn, ms);
    return () => clearTimeout(handle);
  },
  now: () => Date.now(),
};

/** The extension webview's port: validated postMessage bridge wrapped with the built-in Demo Mode. */
export function createWebviewPort(api: VsCodeApiLike, target: MessageTarget, timers: DemoEngineDeps = realTimers): HostPort {
  return withDemo(createVsCodePort(api, target), createDemoEngine(timers));
}

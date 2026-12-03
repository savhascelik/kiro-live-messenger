import type { HostToWebview } from '@kiro-live-messenger/protocol';
import { buildLoungeScript } from './lounge';
import { LOOP_SECONDS, buildCrewScript } from './script';

export interface DemoEngineDeps {
  schedule(fn: () => void, ms: number): () => void;
  now(): number;
}
export interface DemoEngine {
  start(sink: (msg: HostToWebview) => void): void;
  stop(): void;
  later(fn: () => void, ms: number): () => void;
  now(): number;
}

/** Plays the scripted scenario in a loop. Each crew step carries a full snapshot. */
export function createDemoEngine(deps: DemoEngineDeps): DemoEngine {
  let cancels: (() => void)[] = [];
  let running = false;

  const cancelAll = (): void => {
    cancels.forEach((c) => c());
    cancels = [];
  };

  const runLoop = (sink: (msg: HostToWebview) => void, loop: number): void => {
    cancels = [];
    const t0 = deps.now();
    const steps = [...buildCrewScript(t0), ...buildLoungeScript(t0, loop)].sort((a, b) => a.at - b.at);
    for (const step of steps) cancels.push(deps.schedule(() => sink(step.msg), step.at * 1000));
    cancels.push(deps.schedule(() => running && runLoop(sink, loop + 1), LOOP_SECONDS * 1000));
  };

  return {
    start(sink) {
      cancelAll();
      running = true;
      runLoop(sink, 0);
    },
    stop() {
      running = false;
      cancelAll();
    },
    later: (fn, ms) => deps.schedule(fn, ms),
    now: () => deps.now(),
  };
}

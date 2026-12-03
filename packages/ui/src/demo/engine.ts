import type { HostToWebview } from '@kiro-live-messenger/protocol';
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

/** Plays the scripted Kiro Crew scenario in a loop. Each step carries a full snapshot. */
export function createDemoEngine(deps: DemoEngineDeps): DemoEngine {
  let cancels: (() => void)[] = [];
  let running = false;

  const cancelAll = (): void => {
    cancels.forEach((c) => c());
    cancels = [];
  };

  const runLoop = (sink: (msg: HostToWebview) => void): void => {
    cancels = [];
    const t0 = deps.now();
    const steps = buildCrewScript(t0).sort((a, b) => a.at - b.at);
    for (const step of steps) cancels.push(deps.schedule(() => sink(step.msg), step.at * 1000));
    cancels.push(deps.schedule(() => running && runLoop(sink), LOOP_SECONDS * 1000));
  };

  return {
    start(sink) {
      cancelAll();
      running = true;
      runLoop(sink);
    },
    stop() {
      running = false;
      cancelAll();
    },
    later: (fn, ms) => deps.schedule(fn, ms),
    now: () => deps.now(),
  };
}

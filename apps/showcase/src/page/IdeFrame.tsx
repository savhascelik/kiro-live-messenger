import { useEffect, useState } from 'react';
import { MessengerApp } from '@kiro-live-messenger/ui';
import type { HostPort } from '@kiro-live-messenger/ui';
import { FakeEditor } from './FakeEditor';

/** A simulated Kiro IDE window with a prompt-run simulator and the messenger in its side panel. */
export function IdeFrame({ port }: { port: HostPort }) {
  const [crewRunning, setCrewRunning] = useState(false);
  const [simRunning, setSimRunning] = useState(false);
  useEffect(
    () =>
      port.subscribe((msg) => {
        if (msg.type === 'crew/snapshot') setCrewRunning(msg.activity.anyRunning);
        if (msg.type === 'status') setSimRunning(msg.status.windowRunning);
      }),
    [port],
  );
  const running = crewRunning || simRunning;
  return (
    <div className="sc-ide" role="region" aria-label="Simulated Kiro IDE window">
      <div className="sc-ide-title">
        <span>Kiro @ my-app</span>
        <button
          type="button"
          className={simRunning ? 'sc-run-btn is-running' : 'sc-run-btn'}
          onClick={() => port.post({ type: 'crew/simulatePrompt' })}
        >
          {simRunning ? '⏹ Run Prompt in Kiro (20s) · Running…' : '▶ Run Prompt in Kiro (20s)'}
        </button>
      </div>
      <div className="sc-ide-main">
        <div className="sc-activity" aria-hidden="true">
          <span className="sc-act sc-act-on" />
          <span className="sc-act" />
          <span className="sc-act" />
        </div>
        <FakeEditor running={running} />
        <div className="sc-panel">
          <MessengerApp port={port} surface="showcase" />
        </div>
      </div>
    </div>
  );
}

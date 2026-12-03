import { useEffect, useState } from 'react';
import { MessengerApp } from '@kiro-live-messenger/ui';
import type { HostPort } from '@kiro-live-messenger/ui';
import { FakeEditor } from './FakeEditor';

/** A simulated Kiro IDE window with the messenger in its side panel. */
export function IdeFrame({ port }: { port: HostPort }) {
  const [running, setRunning] = useState(false);
  useEffect(
    () =>
      port.subscribe((msg) => {
        if (msg.type === 'crew/snapshot') setRunning(msg.activity.anyRunning);
      }),
    [port],
  );
  return (
    <div className="sc-ide" role="img" aria-label="Simulated Kiro IDE window">
      <div className="sc-ide-title">Kiro @ my-app</div>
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

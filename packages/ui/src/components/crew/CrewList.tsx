import { useState } from 'react';
import type { CrewBuddyView } from '@kiro-live-messenger/protocol';
import { ChevronIcon } from '../../svg/icons';
import { BuddyRow } from './BuddyRow';

function Group({ title, buddies }: { title: string; buddies: CrewBuddyView[] }) {
  const [open, setOpen] = useState(true);
  return (
    <section className="klm-group">
      <button type="button" className="klm-group-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <ChevronIcon open={open} />
        <span>
          {title} ({buddies.length})
        </span>
      </button>
      {open ? <ul className="klm-buddies">{buddies.map((b) => <BuddyRow key={b.id} buddy={b} />)}</ul> : null}
    </section>
  );
}

export function CrewList({ buddies }: { buddies: CrewBuddyView[] }) {
  if (buddies.length === 0) {
    return <p className="klm-empty">No Kiro windows yet. Open Kiro and send a prompt, or turn on Demo Mode.</p>;
  }
  return (
    <div className="klm-crew">
      <Group title="Kiro Windows" buddies={buddies.filter((b) => b.kind === 'window')} />
      <Group title="Crew & Workflows" buddies={buddies.filter((b) => b.kind === 'subagent')} />
    </div>
  );
}

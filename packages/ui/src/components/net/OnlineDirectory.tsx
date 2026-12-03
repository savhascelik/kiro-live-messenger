import { useState } from 'react';
import { useApp } from '../../app/context';
import { Avatar } from '../../svg/Avatar';
import { StatusOrb } from '../../svg/StatusOrb';

/** Live directory of online developers who opted into "Show me in Online Developers list". */
export function OnlineDirectory() {
  const { state, post } = useApp();
  const directory = state.net.directory;
  const [requested, setRequested] = useState<Record<string, true>>({});

  return (
    <section className="klm-dir-section">
      <h4>Online Developers ({directory.length})</h4>
      {directory.length === 0 ? (
        <p className="klm-dir-hint">Developers who enable &ldquo;Show me in Online Developers list&rdquo; appear here live.</p>
      ) : (
        <ul className="klm-directory">
          {directory.map((u) => {
            const sent = Boolean(requested[u.handle]);
            return (
              <li key={u.handle} className="klm-dir-row">
                <Avatar seed={u.handle} size={24} />
                <div className="klm-buddy-text">
                  <span className="klm-buddy-name">
                    <StatusOrb status={u.status} />@{u.handle}
                  </span>
                  {u.pm ? <span className="klm-buddy-pm">{u.pm}</span> : null}
                </div>
                <button
                  type="button"
                  className="klm-btn"
                  disabled={sent}
                  onClick={() => {
                    setRequested((prev) => ({ ...prev, [u.handle]: true }));
                    post({ type: 'net/contactAdd', handle: u.handle });
                  }}
                >
                  {sent ? 'Requested' : '+ Add'}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

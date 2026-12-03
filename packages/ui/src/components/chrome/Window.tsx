import type { ReactNode } from 'react';
import { KiroGhost } from '../../svg/KiroGhost';

/** Window chrome. `onReplay` adds the small title-bar button that replays the sign-in screen. */
export function Window({ children, onReplay }: { children: ReactNode; onReplay?: () => void }) {
  return (
    <div className="klm-window">
      <div className="klm-titlebar">
        <KiroGhost size={16} />
        <span className="klm-title">Kiro Live Messenger</span>
        {onReplay ? (
          <button type="button" className="klm-replay" aria-label="Replay sign-in" title="Replay sign-in" onClick={onReplay}>
            <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
              <ellipse cx="8" cy="9" rx="6.5" ry="2.4" fill="none" stroke="#ffffff" strokeOpacity="0.8" strokeWidth="1" />
              <circle className="klm-replay-a" cx="2.5" cy="9" r="2.1" fill="#46df83" />
              <circle className="klm-replay-b" cx="13.5" cy="9" r="2.1" fill="#63b3ff" />
            </svg>
          </button>
        ) : null}
      </div>
      <div className="klm-body">{children}</div>
    </div>
  );
}

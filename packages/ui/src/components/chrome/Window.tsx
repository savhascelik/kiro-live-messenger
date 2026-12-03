import type { ReactNode } from 'react';
import { KiroGhost } from '../../svg/KiroGhost';

export function Window({ children }: { children: ReactNode }) {
  return (
    <div className="klm-window">
      <div className="klm-titlebar">
        <KiroGhost size={16} />
        <span className="klm-title">Kiro Live Messenger</span>
      </div>
      <div className="klm-body">{children}</div>
    </div>
  );
}

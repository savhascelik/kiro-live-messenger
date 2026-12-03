import { useEffect, useState } from 'react';
import { sanitizePersonalMessage } from '@kiro-live-messenger/protocol';
import { useApp } from '../../app/context';
import { Avatar } from '../../svg/Avatar';
import { StatusMenu } from './StatusMenu';

export function SelfHeader() {
  const { state, post, dispatch } = useApp();
  const net = state.status?.network;
  const canEdit = net?.enabled === true && net.handle !== null;
  const stored = net?.personalMessage ?? '';
  const [pm, setPm] = useState(stored);
  useEffect(() => setPm(stored), [stored]);
  const offline = state.status?.effective === 'offline';
  const name = offline ? 'Appear Offline' : net?.handle ? `@${net.handle}` : state.selfName || 'You';

  const commit = (): void => {
    if (!canEdit || pm === stored) return;
    const clean = sanitizePersonalMessage(pm);
    if (clean.ok) post({ type: 'net/setPersonalMessage', text: clean.text });
    else setPm(stored);
  };

  return (
    <div className="klm-self">
      <Avatar seed={net?.handle ?? (state.selfName || 'you')} size={40} />
      <div className="klm-self-text">
        <div className="klm-self-name">{name}</div>
        <StatusMenu
          status={state.status}
          open={state.view.menuOpen}
          onToggle={(open) => dispatch({ type: 'menu', open })}
          onSelect={(mode) => {
            post({ type: 'status/setMode', mode });
            dispatch({ type: 'menu', open: false });
          }}
        />
        <input
          className="klm-pm"
          type="text"
          aria-label="Personal message"
          placeholder={canEdit ? 'Type a personal message' : 'Personal message (needs network)'}
          maxLength={80}
          value={pm}
          disabled={!canEdit}
          onChange={(e) => setPm(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit();
          }}
        />
      </div>
    </div>
  );
}

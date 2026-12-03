import type { UserPresence } from '@kiro-live-messenger/protocol';
import { useApp } from '../../app/context';
import { Avatar } from '../../svg/Avatar';
import { BlockIcon, CloseIcon, NudgeIcon } from '../../svg/icons';
import { StatusOrb } from '../../svg/StatusOrb';
import { useAutoChatLock } from './useAutoChatLock';

export function ContactRow({ user }: { user: UserPresence }) {
  const { state, post, dispatch } = useApp();
  const unread = state.net.unread[user.handle] ?? 0;
  const locked = useAutoChatLock(state.status, state.unlockGraceUntil);
  return (
    <li className="klm-contact">
      <Avatar seed={user.handle} size={26} />
      <button type="button" className="klm-contact-main" onClick={() => dispatch({ type: 'openChat', chat: user.handle })}>
        <span className="klm-buddy-name">
          <StatusOrb status={user.status} size={11} />@{user.handle}
          {unread > 0 ? <span className="klm-badge">{unread}</span> : null}
        </span>
        <span className="klm-buddy-pm">{user.pm || '\u00a0'}</span>
      </button>
      {user.allowNudges && user.status === 'online' ? (
        <button type="button" className="klm-icon-btn" disabled={locked} aria-label={`Nudge ${user.handle}`} onClick={() => post({ type: 'net/nudge', to: user.handle })}>
          <NudgeIcon />
        </button>
      ) : null}
      <button type="button" className="klm-icon-btn" aria-label={`Block ${user.handle}`} onClick={() => post({ type: 'net/block', handle: user.handle })}>
        <BlockIcon />
      </button>
      <button type="button" className="klm-icon-btn" aria-label={`Remove ${user.handle}`} onClick={() => post({ type: 'net/contactRemove', handle: user.handle })}>
        <CloseIcon />
      </button>
    </li>
  );
}

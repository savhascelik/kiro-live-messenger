import { useContext } from 'react';
import type { CrewBuddyView } from '@kiro-live-messenger/protocol';
import { AppContext } from '../../app/context';
import { Avatar } from '../../svg/Avatar';
import { StatusOrb } from '../../svg/StatusOrb';
import { TypingDots } from './TypingDots';

export function BuddyRow({ buddy }: { buddy: CrewBuddyView }) {
  const app = useContext(AppContext);
  const clickable = buddy.kind === 'window' && app !== null;
  const open = (): void => {
    if (clickable) app.dispatch({ type: 'openCrewChat', buddyId: buddy.id });
  };
  return (
    <li
      className={clickable ? 'klm-buddy is-clickable' : 'klm-buddy'}
      role={clickable ? 'button' : undefined}
      tabIndex={clickable ? 0 : undefined}
      onClick={clickable ? open : undefined}
      onKeyDown={clickable ? (e) => (e.key === 'Enter' || e.key === ' ') && open() : undefined}
    >
      <Avatar seed={buddy.avatarSeed} size={30} />
      <div className="klm-buddy-text">
        <div className="klm-buddy-name">
          <StatusOrb status={buddy.status} size={11} />
          <span>{buddy.displayName}</span>
          {buddy.isSelf ? <span className="klm-tag">you</span> : null}
        </div>
        <div className="klm-buddy-pm">{buddy.typing ? <TypingDots /> : buddy.personalMessage || '\u00a0'}</div>
        {buddy.typing && buddy.personalMessage ? <div className="klm-buddy-pm">{buddy.personalMessage}</div> : null}
      </div>
      {clickable ? <span className="klm-tag klm-prompt-pill">Prompt</span> : null}
    </li>
  );
}

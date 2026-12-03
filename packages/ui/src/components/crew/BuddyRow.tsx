import type { CrewBuddyView } from '@kiro-live-messenger/protocol';
import { Avatar } from '../../svg/Avatar';
import { StatusOrb } from '../../svg/StatusOrb';
import { TypingDots } from './TypingDots';

export function BuddyRow({ buddy }: { buddy: CrewBuddyView }) {
  return (
    <li className="klm-buddy">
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
    </li>
  );
}

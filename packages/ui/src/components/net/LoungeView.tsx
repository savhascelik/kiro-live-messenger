import { LOBBY_ROOM_NAME } from '@kiro-live-messenger/protocol';
import { useApp } from '../../app/context';
import { isDemoLounge } from '../../state/selectors';
import { Avatar } from '../../svg/Avatar';
import { NudgeIcon } from '../../svg/icons';
import { StatusOrb } from '../../svg/StatusOrb';
import { Composer } from './Composer';
import { MessageList } from './MessageList';

export function LoungeView() {
  const { state, post } = useApp();
  const self = state.status?.network.handle ?? null;
  const { members, messages } = state.net.lobby;
  return (
    <div className="klm-lounge">
      <h3 className="klm-room">{LOBBY_ROOM_NAME}</h3>
      {isDemoLounge(state) ? (
        <div className="klm-card klm-vscode-card">
          <span>Simulated lounge. </span>
          <button type="button" className="klm-link" onClick={() => post({ type: 'net/optIn' })}>
            Go live
          </button>
        </div>
      ) : null}
      <ul className="klm-members" aria-label="Lounge members">
        {members.map((m) => (
          <li key={m.handle} className="klm-member">
            <Avatar seed={m.handle} size={20} />
            <StatusOrb status={m.status} size={10} />
            <span className="klm-member-name">@{m.handle}</span>
            {m.handle !== self && m.allowNudges ? (
              <button type="button" className="klm-icon-btn" aria-label={`Nudge ${m.handle}`} onClick={() => post({ type: 'net/nudge', to: m.handle })}>
                <NudgeIcon />
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      <MessageList messages={messages} self={self} />
      <Composer onSend={(text) => post({ type: 'net/sendLobby', text })} />
    </div>
  );
}

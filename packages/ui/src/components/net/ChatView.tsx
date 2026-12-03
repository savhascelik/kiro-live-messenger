import { useApp } from '../../app/context';
import { Composer } from './Composer';
import { MessageList } from './MessageList';
import { useAutoChatLock } from './useAutoChatLock';

export function ChatView({ peer }: { peer: string }) {
  const { state, post, dispatch } = useApp();
  const self = state.status?.network.handle ?? null;
  const messages = state.net.dms[peer] ?? [];
  const locked = useAutoChatLock(state.status, state.unlockGraceUntil);
  return (
    <div className="klm-chat">
      <div className="klm-chat-head">
        <button type="button" className="klm-btn" onClick={() => dispatch({ type: 'openChat', chat: null })}>
          Back
        </button>
        <strong>@{peer}</strong>
      </div>
      <MessageList messages={messages} self={self} />
      {locked ? (
        <div className="klm-card klm-shield klm-auto-shield" role="status">
          <div>
            Kiro finished in this window — time to review your code! Send a prompt in this workspace to unlock chat &amp; nudges.
          </div>
          <button
            type="button"
            className="klm-link klm-shield-escape"
            onClick={() => post({ type: 'status/setMode', mode: 'online' })}
          >
            Need to reply urgently? Switch status to Always Online
          </button>
        </div>
      ) : null}
      <Composer
        disabled={locked}
        onSend={(text) => post({ type: 'net/sendDm', to: peer, text })}
        onNudge={() => post({ type: 'net/nudge', to: peer })}
      />
    </div>
  );
}

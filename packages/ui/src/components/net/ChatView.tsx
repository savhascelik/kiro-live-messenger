import { useApp } from '../../app/context';
import { Composer } from './Composer';
import { MessageList } from './MessageList';

export function ChatView({ peer }: { peer: string }) {
  const { state, post, dispatch } = useApp();
  const self = state.status?.network.handle ?? null;
  const messages = state.net.dms[peer] ?? [];
  return (
    <div className="klm-chat">
      <div className="klm-chat-head">
        <button type="button" className="klm-btn" onClick={() => dispatch({ type: 'openChat', chat: null })}>
          Back
        </button>
        <strong>@{peer}</strong>
      </div>
      <MessageList messages={messages} self={self} />
      <Composer onSend={(text) => post({ type: 'net/sendDm', to: peer, text })} onNudge={() => post({ type: 'net/nudge', to: peer })} />
    </div>
  );
}

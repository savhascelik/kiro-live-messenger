import { useState } from 'react';
import { useApp } from '../../app/context';
import { SendIcon } from '../../svg/icons';
import { StatusOrb } from '../../svg/StatusOrb';

const MAX_PROMPT_CHARS = 1000;

/** Local Crew Prompt Chat: dispatches prompts to any open Kiro window's chat input or Kiro CLI. */
export function CrewChatView({ buddyId }: { buddyId: string }) {
  const { state, post, dispatch } = useApp();
  const [text, setText] = useState('');
  const buddy = state.crew.buddies.find((b) => b.id === buddyId);
  const messages = state.crew.chats[buddyId] ?? [];
  const trimmed = text.trim();
  const valid = trimmed.length >= 1 && trimmed.length <= MAX_PROMPT_CHARS;
  const cliAllowed = valid && state.setup?.trusted !== false;

  const submit = (mode: 'chat' | 'cli'): void => {
    if (!valid) return;
    if (mode === 'cli' && state.setup?.trusted === false) return;
    post({ type: 'crew/sendPrompt', targetBuddyId: buddyId, text: trimmed, mode });
    setText('');
  };

  return (
    <div className="klm-chat klm-crew-chat">
      <div className="klm-chat-head">
        <button type="button" className="klm-btn" onClick={() => dispatch({ type: 'openCrewChat', buddyId: null })}>
          Back
        </button>
        <StatusOrb status={buddy?.status ?? 'online'} size={11} />
        <strong>{buddy?.displayName ?? buddyId}</strong>
      </div>
      <div className="klm-messages">
        {messages.length === 0 ? (
          <div className="klm-empty">
            Send a prompt straight into this Kiro window&apos;s chat input (0 automatic credits), or ask Kiro CLI directly.
          </div>
        ) : (
          messages.map((m, idx) => (
            <div key={`${m.at}-${idx}`} className={m.role === 'user' && m.from === 'You' ? 'klm-msg klm-msg-own' : 'klm-msg'}>
              <span className="klm-msg-from">{m.from}</span>
              {m.role === 'system' ? <span className="klm-tag">status</span> : null}
              <div className="klm-msg-text">{m.text}</div>
            </div>
          ))
        )}
      </div>
      <div className="klm-composer">
        <textarea
          aria-label="Crew prompt"
          rows={3}
          value={text}
          maxLength={MAX_PROMPT_CHARS}
          placeholder="Type a prompt for this Kiro workspace..."
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              submit('chat');
            }
          }}
        />
        <div className="klm-composer-bar">
          <span className="klm-counter">
            {text.length}/{MAX_PROMPT_CHARS}
          </span>
          <button
            type="button"
            className="klm-btn"
            disabled={!cliAllowed}
            title={state.setup?.trusted === false ? 'Trust the workspace to use Kiro CLI' : 'Run non-interactive kiro-cli query'}
            onClick={() => submit('cli')}
          >
            Ask Kiro CLI
          </button>
          <button type="button" className="klm-btn klm-btn-primary" disabled={!valid} onClick={() => submit('chat')}>
            <SendIcon /> Send to Kiro Window
          </button>
        </div>
      </div>
    </div>
  );
}

import { useState } from 'react';
import { MAX_CHAT_CHARS, codePointLength, sanitizeChatText } from '@kiro-live-messenger/protocol';
import { noticeText } from '../../state/notices';
import { NudgeIcon, SendIcon } from '../../svg/icons';

interface Props {
  onSend(text: string): void;
  onNudge?: () => void;
  placeholder?: string;
  disabled?: boolean;
}

export function Composer({ onSend, onNudge, placeholder = 'Type a message', disabled = false }: Props) {
  const [text, setText] = useState('');
  const check = sanitizeChatText(text);
  const reason = text.trim() !== '' && !check.ok ? noticeText(check.reason, null) : null;
  const send = (): void => {
    if (disabled || !check.ok) return;
    onSend(check.text);
    setText('');
  };
  return (
    <div className="klm-composer">
      <textarea
        aria-label="Message"
        rows={2}
        value={text}
        placeholder={placeholder}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            send();
          }
        }}
      />
      <div className="klm-composer-bar">
        <span className="klm-counter">
          {codePointLength(text)}/{MAX_CHAT_CHARS}
        </span>
        {onNudge ? (
          <button type="button" className="klm-btn" disabled={disabled} onClick={onNudge}>
            <NudgeIcon /> Nudge
          </button>
        ) : null}
        <button type="button" className="klm-btn klm-btn-primary" disabled={disabled || !check.ok} onClick={send}>
          <SendIcon /> Send
        </button>
      </div>
      {reason ? <div className="klm-reason">{reason}</div> : null}
    </div>
  );
}

import { useEffect, useRef } from 'react';
import type { ChatMsg } from '@kiro-live-messenger/protocol';

function clock(at: number): string {
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function MessageList({ messages, self }: { messages: ChatMsg[]; self: string | null }) {
  const end = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    end.current?.scrollIntoView?.({ block: 'end' });
  }, [messages.length]);
  if (messages.length === 0) return <p className="klm-empty">No messages yet. Say hi.</p>;
  return (
    <div className="klm-messages" role="log">
      {messages.map((m) => (
        <div key={m.id} className={m.from === self ? 'klm-msg klm-msg-own' : 'klm-msg'}>
          <span className="klm-msg-from">@{m.from}</span>
          <span className="klm-msg-time">{clock(m.at)}</span>
          <div className="klm-msg-text">{m.text}</div>
        </div>
      ))}
    </div>
  );
}

import { useEffect, useRef } from 'react';
import { useApp } from '../../app/context';
import { Avatar } from '../../svg/Avatar';
import { ChatView } from './ChatView';
import { ContactRow } from './ContactRow';
import { OnlineDirectory } from './OnlineDirectory';
import { PrivacyToggles } from './PrivacyToggles';
import { SearchBox } from './SearchBox';

/** Only mutually accepted contacts can chat 1:1 or nudge; everyone else starts as a request. */
export function ContactsView() {
  const { state, post } = useApp();
  const { contacts, requestsIn, blocked } = state.net;
  const highlight = state.view.highlight;
  const marked = useRef<HTMLLIElement | null>(null);
  useEffect(() => marked.current?.scrollIntoView?.({ block: 'nearest' }), [highlight]);
  if (state.view.chat !== null) return <ChatView peer={state.view.chat} />;
  return (
    <div className="klm-contacts">
      <SearchBox />
      {requestsIn.length > 0 ? (
        <section>
          <h4>Contact requests</h4>
          <ul className="klm-requests">
            {requestsIn.map((h) => (
              <li key={h} ref={h === highlight ? marked : undefined} className={h === highlight ? 'klm-request is-marked' : 'klm-request'}>
                <Avatar seed={h} size={20} />
                <span>@{h}</span>
                <button type="button" className="klm-btn" onClick={() => post({ type: 'net/contactRespond', handle: h, accept: true })}>
                  Accept
                </button>
                <button type="button" className="klm-btn" onClick={() => post({ type: 'net/contactRespond', handle: h, accept: false })}>
                  Decline
                </button>
                <button type="button" className="klm-btn" onClick={() => post({ type: 'net/block', handle: h })}>
                  Block
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <ul className="klm-buddies">
        {contacts.map((u) => (
          <ContactRow key={u.handle} user={u} />
        ))}
      </ul>
      {contacts.length === 0 ? <p className="klm-empty">No contacts yet. Search for a @handle and send a request.</p> : null}
      <OnlineDirectory />
      {blocked.length > 0 ? (
        <section>
          <h4>Blocked</h4>
          <ul className="klm-requests">
            {blocked.map((h) => (
              <li key={h}>
                <span>@{h}</span>
                <button type="button" className="klm-btn" onClick={() => post({ type: 'net/unblock', handle: h })}>
                  Unblock
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <PrivacyToggles />
    </div>
  );
}

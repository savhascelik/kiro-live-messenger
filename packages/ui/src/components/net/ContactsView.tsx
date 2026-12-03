import { useApp } from '../../app/context';
import { ChatView } from './ChatView';
import { ContactRow } from './ContactRow';
import { PrivacyToggles } from './PrivacyToggles';
import { SearchBox } from './SearchBox';

export function ContactsView() {
  const { state, post } = useApp();
  const { contacts, requestsIn, blocked } = state.net;
  if (state.status?.network.guest) {
    return (
      <div>
        <p className="klm-empty">Guests can use the lounge only. Install the extension to add contacts and send direct messages.</p>
        <PrivacyToggles />
      </div>
    );
  }
  if (state.view.chat !== null) return <ChatView peer={state.view.chat} />;
  return (
    <div className="klm-contacts">
      <SearchBox />
      {requestsIn.length > 0 ? (
        <section>
          <h4>Requests</h4>
          <ul className="klm-requests">
            {requestsIn.map((h) => (
              <li key={h}>
                <span>@{h}</span>
                <button type="button" className="klm-btn" onClick={() => post({ type: 'net/contactRespond', handle: h, accept: true })}>
                  Accept
                </button>
                <button type="button" className="klm-btn" onClick={() => post({ type: 'net/contactRespond', handle: h, accept: false })}>
                  Decline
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
      {contacts.length === 0 ? <p className="klm-empty">No contacts yet.</p> : null}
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

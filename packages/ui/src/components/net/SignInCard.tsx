import { useEffect, useRef, useState } from 'react';
import { normalizeHandle } from '@kiro-live-messenger/protocol';
import { useApp } from '../../app/context';
import { TwinOrbit } from '../../svg/TwinOrbit';

/** Unified single-step classic sign-in card replacing separate opt-in and handle-claim screens. */
export function SignInCard() {
  const { state, post } = useApp();
  const net = state.status?.network;
  const calcSearchable = () => (net?.enabled ? net.searchable : Boolean(net?.searchable || state.surface === 'showcase'));
  const calcNudges = () => (net?.enabled ? net.allowNudges : true);
  const [value, setValue] = useState(net?.handle ?? '');
  const [searchable, setSearchable] = useState(calcSearchable);
  const [allowNudges, setAllowNudges] = useState(calcNudges);
  const touched = useRef({ handle: false, searchable: false, nudges: false });

  useEffect(() => {
    if (!touched.current.handle && net?.handle) setValue(net.handle);
    if (!touched.current.searchable) setSearchable(net?.enabled ? net.searchable : Boolean(net?.searchable || state.surface === 'showcase'));
    if (!touched.current.nudges) setAllowNudges(net?.enabled ? net.allowNudges : true);
  }, [net?.handle, net?.enabled, net?.searchable, net?.allowNudges, state.surface]);

  const handle = normalizeHandle(value);
  const invalid = value.trim() !== '' && handle === null;

  return (
    <form
      className="klm-card klm-signin-card"
      onSubmit={(e) => {
        e.preventDefault();
        if (handle !== null) post({ type: 'net/signIn', handle, searchable, allowNudges });
      }}
    >
      <div className="klm-signin-art">
        <TwinOrbit width={132} />
      </div>
      <h3>Sign in to Kiro Live Messenger</h3>
      <label className="klm-signin-field">
        <span>Your @handle</span>
        <input
          type="text"
          aria-label="Handle"
          placeholder="@your_handle"
          value={value}
          maxLength={21}
          onChange={(e) => {
            touched.current.handle = true;
            setValue(e.target.value);
          }}
        />
      </label>
      {invalid ? <div className="klm-reason klm-bad">Use 3 to 20 letters, digits or underscores.</div> : null}
      <label className="klm-signin-check">
        <input
          type="checkbox"
          checked={searchable}
          onChange={(e) => {
            touched.current.searchable = true;
            setSearchable(e.target.checked);
          }}
        />
        <span>Show me in Online Developers list</span>
      </label>
      <label className="klm-signin-check">
        <input
          type="checkbox"
          checked={allowNudges}
          onChange={(e) => {
            touched.current.nudges = true;
            setAllowNudges(e.target.checked);
          }}
        />
        <span>Allow Contacts to Nudge me</span>
      </label>
      <p className="klm-signin-privacy">
        Only your @handle, status and 1:1 messages are sent. Code, prompts and paths never leave your machine.
      </p>
      <button type="submit" className="klm-btn klm-btn-primary klm-signin-btn" disabled={handle === null}>
        Sign In
      </button>
    </form>
  );
}

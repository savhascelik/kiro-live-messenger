import { useState } from 'react';
import { normalizeHandle } from '@kiro-live-messenger/protocol';
import { useApp } from '../../app/context';

export function HandleClaim() {
  const { post } = useApp();
  const [value, setValue] = useState('');
  const handle = normalizeHandle(value);
  const invalid = value.trim() !== '' && handle === null;
  return (
    <form
      className="klm-card klm-vscode-card"
      onSubmit={(e) => {
        e.preventDefault();
        if (handle !== null) post({ type: 'net/claimHandle', handle });
      }}
    >
      <h3>Pick your @handle</h3>
      <p>No password or email. Your handle is tied to a key kept on this machine.</p>
      <input
        type="text"
        aria-label="Handle"
        placeholder="@your_handle"
        value={value}
        maxLength={21}
        onChange={(e) => setValue(e.target.value)}
      />
      {invalid ? <div className="klm-reason">Use 3 to 20 letters, digits or underscores.</div> : null}
      <button type="submit" className="klm-btn klm-btn-primary" disabled={handle === null}>
        Claim handle
      </button>
    </form>
  );
}

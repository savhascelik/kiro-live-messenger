import { useApp } from '../../app/context';

export function OptInCard() {
  const { post } = useApp();
  return (
    <div className="klm-card klm-vscode-card">
      <h3>Chat with other Kiro developers</h3>
      <p>
        Network is off, so nothing leaves this machine. If you opt in, only your @handle, status and the messages you type are sent. Code,
        prompts and file paths are never sent.
      </p>
      <button type="button" className="klm-btn klm-btn-primary" onClick={() => post({ type: 'net/optIn' })}>
        Turn on network
      </button>
    </div>
  );
}

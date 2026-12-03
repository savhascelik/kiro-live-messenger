import { useApp } from '../../app/context';

export function SetupCard() {
  const { state, post } = useApp();
  const setup = state.setup;
  if (state.surface !== 'webview' || !setup || setup.install === 'current') return null;
  const outdated = setup.install === 'outdated';
  return (
    <div className="klm-card klm-vscode-card">
      <h3>{outdated ? 'Update the Kiro hook' : 'Connect your Kiro windows'}</h3>
      <p>The hook records tool activity locally so your windows and crews show up as buddies. Nothing leaves this machine.</p>
      <ul className="klm-paths">
        <li>Hook: {setup.paths.hookFile}</li>
        <li>Recorder: {setup.paths.recorder}</li>
        <li>Stream folder: {setup.paths.streamDir}</li>
      </ul>
      {!setup.trusted ? <p className="klm-bad">Trust this workspace to install the hook.</p> : null}
      {setup.nodeOk === false ? <p className="klm-bad">Node.js was not found, so the hook cannot run.</p> : null}
      <button
        type="button"
        className="klm-btn klm-btn-primary"
        disabled={setup.working || !setup.trusted}
        onClick={() => post({ type: outdated ? 'setup/update' : 'setup/install' })}
      >
        {outdated ? 'Update hook' : 'Install hook'}
      </button>
      {outdated ? (
        <button type="button" className="klm-btn" disabled={setup.working} onClick={() => post({ type: 'setup/remove' })}>
          Remove hook
        </button>
      ) : null}
    </div>
  );
}

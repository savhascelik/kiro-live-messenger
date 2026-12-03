import { useApp } from '../../app/context';
import { StatusOrb } from '../../svg/StatusOrb';

const LABEL = { online: 'Online', busy: 'Busy', offline: 'Appear Offline' } as const;

/** Thin bottom status bar: your status, how many Kiro sessions run, and the Demo / Live Hook switch. */
export function StatusStrip() {
  const { state, post } = useApp();
  const effective = state.status?.effective ?? 'offline';
  const running = state.crew.activity.runningCount;
  const auto = state.status?.mode === 'auto';
  const demo = state.demoActive;
  const canToggle = state.surface === 'webview';
  return (
    <div className="klm-strip" role="contentinfo">
      <StatusOrb status={effective} size={10} />
      <span className="klm-strip-status">
        {LABEL[effective]}
        {auto ? ' (Auto)' : ''}
      </span>
      <span className="klm-strip-sep" />
      <span className="klm-strip-run">{running > 0 ? `Kiro working: ${running}` : 'Kiro idle'}</span>
      <button
        type="button"
        className={`klm-strip-mode${demo ? ' is-demo' : ' is-live'}`}
        aria-pressed={!demo}
        disabled={!canToggle}
        title={canToggle ? (demo ? 'Switch to the live hook stream' : 'Switch to Demo Mode') : 'The browser showcase always runs the demo'}
        onClick={() => post({ type: 'settings/setDemo', value: demo ? 'off' : 'on' })}
      >
        {demo ? 'Demo' : 'Live Hook'}
      </button>
    </div>
  );
}

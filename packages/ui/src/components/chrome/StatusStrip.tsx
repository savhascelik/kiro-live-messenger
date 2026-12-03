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
        title={demo ? 'Leave the demo and show live data only' : 'Show the simulated Kiro Crew'}
        onClick={() => post({ type: 'settings/setDemo', value: demo ? 'off' : 'on' })}
      >
        {demo ? 'Demo' : state.surface === 'showcase' ? 'Live' : 'Live Hook'}
      </button>
    </div>
  );
}

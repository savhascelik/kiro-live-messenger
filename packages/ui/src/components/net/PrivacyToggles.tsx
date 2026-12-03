import { useApp } from '../../app/context';

export function PrivacyToggles() {
  const { state, post } = useApp();
  const net = state.status?.network;
  if (!net) return null;
  return (
    <fieldset className="klm-privacy">
      <legend>Privacy</legend>
      <label>
        <input
          type="checkbox"
          checked={net.searchable}
          onChange={(e) => post({ type: 'net/setPrefs', searchable: e.target.checked, allowNudges: net.allowNudges })}
        />
        Show me in Online Developers list
      </label>
      <label>
        <input
          type="checkbox"
          checked={net.allowNudges}
          onChange={(e) => post({ type: 'net/setPrefs', searchable: net.searchable, allowNudges: e.target.checked })}
        />
        Allow Contacts to Nudge me
      </label>
    </fieldset>
  );
}

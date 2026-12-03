import { useApp } from '../../app/context';
import { totalUnread } from '../../state/selectors';
import type { Tab } from '../../state/types';

const TABS: { tab: Tab; label: string }[] = [
  { tab: 'crew', label: 'Crew' },
  { tab: 'contacts', label: 'Contacts' },
];

export function Tabs() {
  const { state, dispatch } = useApp();
  const badge = (tab: Tab): number => (tab === 'contacts' ? totalUnread(state) : 0);
  return (
    <div className="klm-tabs" role="tablist">
      {TABS.map(({ tab, label }) => {
        const n = badge(tab);
        return (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={state.view.tab === tab}
            className={state.view.tab === tab ? 'klm-tab klm-tab-on' : 'klm-tab'}
            onClick={() => dispatch({ type: 'tab', tab })}
          >
            {label}
            {n > 0 ? <span className="klm-badge">{n > 9 ? '9+' : n}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

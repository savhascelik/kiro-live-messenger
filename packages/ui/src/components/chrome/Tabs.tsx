import { useApp } from '../../app/context';
import type { Tab } from '../../state/types';

const TABS: { tab: Tab; label: string }[] = [
  { tab: 'crew', label: 'Crew' },
  { tab: 'lounge', label: 'Lounge' },
  { tab: 'contacts', label: 'Contacts' },
];

export function Tabs() {
  const { state, dispatch } = useApp();
  const contactUnread = Object.entries(state.net.unread)
    .filter(([key]) => key !== 'lounge')
    .reduce((sum, [, n]) => sum + n, 0);
  const badge = (tab: Tab): number => (tab === 'lounge' ? (state.net.unread.lounge ?? 0) : tab === 'contacts' ? contactUnread : 0);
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

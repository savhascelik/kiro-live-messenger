import type { StatusMode, StatusState } from '@kiro-live-messenger/protocol';
import { ChevronIcon } from '../../svg/icons';
import { StatusOrb } from '../../svg/StatusOrb';

export const MODE_LABELS: Record<StatusMode, string> = {
  auto: 'Auto: Open While Kiro Works',
  online: 'Online',
  busy: 'Busy',
  offline: 'Appear Offline',
};
const MODES: StatusMode[] = ['auto', 'online', 'busy', 'offline'];

export function modeSuffix(status: StatusState | null): string {
  if (!status || status.mode !== 'auto') return '';
  return status.anyRunning ? ' (Kiro working)' : ' (focus shield)';
}

interface Props {
  status: StatusState | null;
  open: boolean;
  onToggle(open: boolean): void;
  onSelect(mode: StatusMode): void;
}

export function StatusMenu({ status, open, onToggle, onSelect }: Props) {
  const mode = status?.mode ?? 'auto';
  const effective = status?.effective ?? 'busy';
  return (
    <div className="klm-statusmenu">
      <button type="button" className="klm-status-trigger" aria-haspopup="menu" aria-expanded={open} onClick={() => onToggle(!open)}>
        <StatusOrb status={effective} />
        <span className="klm-status-label">
          {MODE_LABELS[mode]}
          {modeSuffix(status)}
        </span>
        <ChevronIcon open={open} />
      </button>
      {open ? (
        <ul className="klm-menu" role="menu">
          {MODES.map((m) => (
            <li key={m} role="none">
              <button type="button" role="menuitemradio" aria-checked={m === mode} className="klm-menu-item" onClick={() => onSelect(m)}>
                {MODE_LABELS[m]}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

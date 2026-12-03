import { TOOL_CATEGORIES } from '@kiro-live-messenger/protocol';
import type { SummaryCard } from '@kiro-live-messenger/protocol';
import { CloseIcon } from '../../svg/icons';

export function formatDuration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
}

export function SummaryCardView({ card, onDismiss }: { card: SummaryCard; onDismiss(): void }) {
  const counts = TOOL_CATEGORIES.filter((c) => card.toolCounts[c] > 0);
  return (
    <article className="klm-card klm-summary">
      <header className="klm-card-head">
        <strong>{card.displayName} finished</strong>
        <button type="button" className="klm-icon-btn" aria-label="Dismiss summary" onClick={onDismiss}>
          <CloseIcon />
        </button>
      </header>
      <p>
        {card.toolTotal} tool calls in {formatDuration(card.endedAt - card.startedAt)}
        {counts.length > 0 ? `: ${counts.map((c) => `${card.toolCounts[c]} ${c}`).join(', ')}` : ''}
      </p>
      {card.files.length > 0 ? (
        <ul className="klm-files">
          {card.files.map((f) => (
            <li key={f}>{f}</li>
          ))}
          {card.moreFiles > 0 ? <li>+{card.moreFiles} more</li> : null}
        </ul>
      ) : null}
      {card.tests.pass + card.tests.fail > 0 ? (
        <p className={card.tests.fail > 0 ? 'klm-bad' : 'klm-good'}>
          Tests: {card.tests.pass} passed, {card.tests.fail} failed
        </p>
      ) : null}
    </article>
  );
}

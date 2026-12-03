import { useApp } from '../../app/context';

export function FinishedBanner() {
  const { state } = useApp();
  if (state.finishedAt === null || state.status?.mode !== 'auto') return null;
  return <div className="klm-finished">Kiro finished. Focus shield is back on.</div>;
}

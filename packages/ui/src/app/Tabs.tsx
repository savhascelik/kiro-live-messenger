import { useApp } from './context';
import { SummaryCardView } from '../components/crew/SummaryCardView';
import { CrewList } from '../components/crew/CrewList';
import { FinishedBanner } from '../components/crew/FinishedBanner';
import { ContactsView } from '../components/net/ContactsView';
import { FocusShield } from '../components/net/FocusShield';
import { HandleClaim } from '../components/net/HandleClaim';
import { LoungeView } from '../components/net/LoungeView';
import { OptInCard } from '../components/net/OptInCard';
import { SetupCard } from '../components/setup/SetupCard';
import { netGate } from '../state/selectors';

export function CrewTab() {
  const { state, dispatch } = useApp();
  return (
    <div>
      <SetupCard />
      <FinishedBanner />
      {state.summaries.map((card, index) => (
        <SummaryCardView key={`${card.buddyId}-${card.endedAt}`} card={card} onDismiss={() => dispatch({ type: 'dismissSummary', index })} />
      ))}
      <CrewList buddies={state.crew.buddies} />
    </div>
  );
}

function useGated(lounge: boolean) {
  const { state } = useApp();
  const gate = netGate(state);
  if (gate === 'optin') return <OptInCard />;
  if (gate === 'claim') return <HandleClaim />;
  const effective = state.status?.effective;
  if (effective === 'offline') return <FocusShield mode="offline" />;
  if (lounge && effective === 'busy') return <FocusShield mode="busy" />;
  if (gate === 'connecting') return <FocusShield mode="connecting" />;
  return null;
}

export function LoungeTab() {
  return useGated(true) ?? <LoungeView />;
}

export function ContactsTab() {
  return useGated(false) ?? <ContactsView />;
}

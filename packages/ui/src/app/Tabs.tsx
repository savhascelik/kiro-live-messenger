import { useApp } from './context';
import { SummaryCardView } from '../components/crew/SummaryCardView';
import { CrewChatView } from '../components/crew/CrewChatView';
import { CrewList } from '../components/crew/CrewList';
import { FinishedBanner } from '../components/crew/FinishedBanner';
import { ContactsView } from '../components/net/ContactsView';
import { FocusShield } from '../components/net/FocusShield';
import { SignInCard } from '../components/net/SignInCard';
import { SetupCard } from '../components/setup/SetupCard';
import { netGate } from '../state/selectors';

export function CrewTab() {
  const { state, dispatch } = useApp();
  if (state.view.crewChat !== null) return <CrewChatView buddyId={state.view.crewChat} />;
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

function useGated() {
  const { state } = useApp();
  const gate = netGate(state);
  if (gate === 'signin') return <SignInCard />;
  const effective = state.status?.effective;
  if (effective === 'offline') return <FocusShield mode="offline" />;
  if (gate === 'connecting') return <FocusShield mode="connecting" />;
  return null;
}

export function ContactsTab() {
  return useGated() ?? <ContactsView />;
}

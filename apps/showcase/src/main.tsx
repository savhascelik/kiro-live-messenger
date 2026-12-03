import { createRoot } from 'react-dom/client';
import { createDemoEngine, withDemo } from '@kiro-live-messenger/ui';
import { createShowcaseHost } from './host/showcaseHost';
import { createBrowserLobbyClient } from './lobby/lobbyClient';
import { ShowcasePage } from './page/ShowcasePage';
import { LINKS } from './page/links';
import './showcase.css';

const host = createShowcaseHost({
  lobby: createBrowserLobbyClient(),
  openUrl: (target) => void window.open(LINKS[target], '_blank', 'noopener,noreferrer'),
});
const engine = createDemoEngine({
  schedule: (fn, ms) => {
    const handle = setTimeout(fn, ms);
    return () => clearTimeout(handle);
  },
  now: () => Date.now(),
});
const container = document.getElementById('root');
if (container) createRoot(container).render(<ShowcasePage port={withDemo(host, engine)} />);

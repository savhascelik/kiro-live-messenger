import { createRoot } from 'react-dom/client';
import { createDemoEngine, withDemo } from '@kiro-live-messenger/ui';
import { createAttention } from './host/attention';
import type { AttentionDeps } from './host/attention';
import { createShowcaseHost } from './host/showcaseHost';
import { createBrowserRelay } from './lobby/lobbyClient';
import { ShowcasePage } from './page/ShowcasePage';
import { LINKS } from './page/links';
import './showcase.css';

const { client, identity } = createBrowserRelay();
const attention = createAttention({
  doc: document,
  notification: typeof Notification === 'function' ? (Notification as unknown as AttentionDeps['notification']) : null,
  setInterval: (fn, ms) => setInterval(fn, ms),
  clearInterval: (h) => clearInterval(h as ReturnType<typeof setInterval>),
  self: () => identity.handle(),
});
const host = createShowcaseHost({
  client,
  identity,
  attention,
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

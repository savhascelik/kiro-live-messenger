import { KiroGhost } from '@kiro-live-messenger/ui';
import type { HostPort } from '@kiro-live-messenger/ui';
import { IdeFrame } from './IdeFrame';
import { LINKS } from './links';

const FEATURES = [
  ['Kiro Crew', 'Every Kiro window and background crew shows up as a buddy. Running tools stream into their personal message.'],
  ['Nudge on failure', 'A failing test shakes the panel. A Stop drops a summary card with the tools and files touched.'],
  ['Break-time lounge', 'Opt in and chat with other developers while your agent works. The Lounge opens only while Kiro is busy.'],
  ['Retro, drawn by hand', 'Luna-style SVG art and sounds synthesized in your browser. All art and sound are our own.'],
];

export function ShowcasePage({ port }: { port: HostPort }) {
  return (
    <div className="sc-page">
      <header className="sc-hero">
        <KiroGhost size={56} />
        <h1>Kiro Live Messenger</h1>
        <p>Your Kiro agents as buddies in a messenger inspired by mid-2000s desktop messengers.</p>
        <div className="sc-cta">
          <button type="button" className="sc-btn" onClick={() => port.post({ type: 'net/optIn' })}>
            Join the live lounge
          </button>
          <a className="sc-btn sc-btn-alt" href={LINKS.repository} target="_blank" rel="noopener noreferrer">
            View on GitHub
          </a>
        </div>
        <p className="sc-hint">Joining connects you as a guest to the shared lounge. Open the Lounge tab to chat or send a Nudge.</p>
      </header>
      <section className="sc-demo">
        <IdeFrame port={port} />
      </section>
      <section className="sc-features">
        {FEATURES.map(([title, text]) => (
          <article key={title} className="sc-feature">
            <h2>{title}</h2>
            <p>{text}</p>
          </article>
        ))}
      </section>
      <section className="sc-privacy">
        <h2>Privacy first</h2>
        <p>
          The Kiro Crew is 100% local. The network is off until you opt in, and then only your handle, status and typed messages are sent. Code,
          prompts and file paths never leave your machine.
        </p>
      </section>
      <footer className="sc-footer">
        <a href={LINKS.repository} target="_blank" rel="noopener noreferrer">
          Repository
        </a>
        <a href={LINKS.homepage}>livemessenger.flownie.com</a>
        <span>MIT licensed</span>
      </footer>
    </div>
  );
}

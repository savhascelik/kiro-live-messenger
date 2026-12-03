import { KiroGhost } from '@kiro-live-messenger/ui';
import type { HostPort } from '@kiro-live-messenger/ui';
import { IdeFrame } from './IdeFrame';
import { LINKS } from './links';

const FEATURES = [
  ['Kiro Crew', 'Every Kiro window and background crew shows up as a buddy. Running tools stream into their personal message.'],
  ['Nudge on failure', 'A failing test shakes the panel. A Stop drops a summary card with the tools and files touched.'],
  ['Private 1:1 contacts', 'Opt in, claim a @handle and add other Kiro developers. Chat and Nudge only between contacts who both said yes.'],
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
            Go live and claim a @handle
          </button>
          <a className="sc-btn sc-btn-alt" href={LINKS.repository} target="_blank" rel="noopener noreferrer">
            View on GitHub
          </a>
        </div>
        <p className="sc-hint">
          Going live ends the demo and signs you in with a key made in this browser. No password, no email. Add a contact by @handle; once they
          accept, you can chat 1:1 and send a Nudge to the Kiro IDE on the other side.
        </p>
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
          The Kiro Crew is 100% local. The network is off until you opt in, and then only your handle, status and the messages you type to accepted contacts are sent. Links are refused and messages are never stored. Code,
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

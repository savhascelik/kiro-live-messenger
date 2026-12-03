import type { HostToWebview, ServerFrame } from '@kiro-live-messenger/protocol';

export interface AlertDeps {
  /** The side panel is open and visible. */
  panelVisible(): boolean;
  /** The IDE window has OS focus. */
  windowFocused(): boolean;
  /** True only for the single active/last-focused Kiro window across all open windows. */
  isLeader?(): boolean;
  allowNudges(): boolean;
  showInfo(message: string, action: string): PromiseLike<string | undefined>;
  focusPanel(): PromiseLike<unknown>;
  post(msg: HostToWebview): void;
  /** Delay before delivering messages/nudges to a panel that was just revealed (~220 ms). */
  revealDelayMs?: number;
  setTimeout(fn: () => void, ms: number): unknown;
}

const PREVIEW_CHARS = 60;
const DEFAULT_REVEAL_MS = 220;

function preview(text: string): string {
  const flat = text.replace(/\s+/g, ' ');
  const cps = [...flat];
  return cps.length > PREVIEW_CHARS ? `${cps.slice(0, PREVIEW_CHARS - 1).join('')}…` : flat;
}

/**
 * Single-leader IDE alerts:
 * - Non-leader background Kiro windows stay 100% quiet.
 * - Focused leader window with hidden panel auto-reveals the Luna webview so the glossy slide-up
 *   alert card / chime / nudge shake plays directly inside Kiro without a grey OS/IDE toast.
 * - Unfocused leader window shows at most one IDE notification at a time (and reveals on nudge).
 */
export class NetAlerts {
  private infoActive = false;
  private latestTarget: { handle: string; view: 'chat' | 'request' } | null = null;

  constructor(private readonly deps: AlertDeps) {}

  /** Returns true when it took over delivering `msgs` to the webview. */
  onFrame(frame: ServerFrame, self: string | null, msgs: HostToWebview[]): boolean {
    const d = this.deps;
    if (!(d.isLeader ?? (() => true))()) return false;
    const visible = d.panelVisible();
    const focused = d.windowFocused();

    if (frame.t === 'nudge_in' && d.allowNudges() && !visible) {
      return this.revealAndDeliver(msgs);
    }
    if (frame.t === 'dm_msg' && frame.msg.from !== self) {
      if (!visible && focused) return this.revealAndDeliver(msgs);
      if (!focused) this.offer(`@${frame.msg.from}: ${preview(frame.msg.text)}`, 'Open Chat', frame.msg.from, 'chat');
      return false;
    }
    if (frame.t === 'contact_request') {
      if (!visible && focused) return this.revealAndDeliver(msgs);
      if (!focused) this.offer(`@${frame.from} wants to add you as a contact.`, 'View Request', frame.from, 'request');
      return false;
    }
    return false;
  }

  private revealAndDeliver(msgs: HostToWebview[]): true {
    const d = this.deps;
    void Promise.resolve(d.focusPanel()).then(() => {
      d.setTimeout(() => msgs.forEach((m) => d.post(m)), d.revealDelayMs ?? DEFAULT_REVEAL_MS);
    });
    return true;
  }

  private offer(message: string, action: string, handle: string, view: 'chat' | 'request'): void {
    const d = this.deps;
    this.latestTarget = { handle, view };
    if (this.infoActive) return;
    this.infoActive = true;
    void Promise.resolve(d.showInfo(message, action))
      .then(async (pick) => {
        const target = this.latestTarget;
        this.infoActive = false;
        if (pick !== action || !target) return;
        await d.focusPanel();
        d.post({ type: 'ui/openContact', handle: target.handle, view: target.view });
      })
      .catch(() => {
        this.infoActive = false;
      });
  }
}

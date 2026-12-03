import type { HostToWebview, ServerFrame } from '@kiro-live-messenger/protocol';

export interface AlertDeps {
  /** The side panel is open and visible. */
  panelVisible(): boolean;
  /** The IDE window has OS focus. */
  windowFocused(): boolean;
  allowNudges(): boolean;
  showInfo(message: string, action: string): PromiseLike<string | undefined>;
  focusPanel(): PromiseLike<unknown>;
  post(msg: HostToWebview): void;
  /** Delay before re-delivering a nudge to a panel that was just revealed, so the shake is seen. */
  revealDelayMs?: number;
  setTimeout(fn: () => void, ms: number): unknown;
}

const PREVIEW_CHARS = 60;

function preview(text: string): string {
  const flat = text.replace(/\s+/g, ' ');
  const cps = [...flat];
  return cps.length > PREVIEW_CHARS ? `${cps.slice(0, PREVIEW_CHARS - 1).join('')}…` : flat;
}

/**
 * IDE-level alerts for the global network. When the panel is hidden or the window is not
 * focused, a 1:1 message or contact request raises a real notification whose action opens the
 * panel on that contact, and a Nudge from an accepted contact reveals the panel and shakes it.
 */
export class NetAlerts {
  constructor(private readonly deps: AlertDeps) {}

  /** Returns true when it took over delivering `msgs` to the webview. */
  onFrame(frame: ServerFrame, self: string | null, msgs: HostToWebview[]): boolean {
    const d = this.deps;
    const away = !d.panelVisible() || !d.windowFocused();
    if (frame.t === 'dm_msg' && frame.msg.from !== self && away) {
      this.offer(`@${frame.msg.from}: ${preview(frame.msg.text)}`, 'Open Chat', frame.msg.from, 'chat');
    } else if (frame.t === 'contact_request' && away) {
      this.offer(`@${frame.from} wants to add you as a contact.`, 'View Request', frame.from, 'request');
    } else if (frame.t === 'nudge_in' && d.allowNudges() && !d.panelVisible()) {
      void Promise.resolve(d.focusPanel()).then(() => {
        d.setTimeout(() => msgs.forEach((m) => d.post(m)), d.revealDelayMs ?? 300);
      });
      return true;
    }
    return false;
  }

  private offer(message: string, action: string, handle: string, view: 'chat' | 'request'): void {
    const d = this.deps;
    void Promise.resolve(d.showInfo(message, action)).then(async (pick) => {
      if (pick !== action) return;
      await d.focusPanel();
      d.post({ type: 'ui/openContact', handle, view });
    });
  }
}

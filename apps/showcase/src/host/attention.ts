import type { ServerFrame } from '@kiro-live-messenger/protocol';

export interface NotificationLike {
  permission: string;
  requestPermission(): Promise<string>;
}
export interface AttentionDeps {
  doc: { hidden: boolean; title: string; addEventListener(type: 'visibilitychange', fn: () => void): void };
  /** The browser Notification constructor, or null when unsupported. */
  notification: (NotificationLike & (new (title: string, options: { body: string; tag: string }) => unknown)) | null;
  setInterval(fn: () => void, ms: number): unknown;
  clearInterval(handle: unknown): void;
  self(): string | null;
}

const BLINK_MS = 1000;

/**
 * Background-tab alerts for the showcase: while the tab is hidden, a 1:1 message, contact
 * request or Nudge makes the tab title blink and, when the visitor allowed it, shows a system
 * notification. The title is restored as soon as the tab is visible again.
 */
export function createAttention(deps: AttentionDeps) {
  const base = deps.doc.title;
  let blink: unknown = null;
  let on = false;
  const stop = (): void => {
    if (blink !== null) deps.clearInterval(blink);
    blink = null;
    deps.doc.title = base;
  };
  deps.doc.addEventListener('visibilitychange', () => {
    if (!deps.doc.hidden) stop();
  });
  const alert = (line: string): void => {
    if (blink === null) {
      blink = deps.setInterval(() => {
        on = !on;
        deps.doc.title = on ? `\u2709 ${line}` : base;
      }, BLINK_MS);
    }
    const N = deps.notification;
    if (N && N.permission === 'granted') {
      try {
        new N('Kiro Live Messenger', { body: line, tag: 'klm' });
      } catch {
        /* notifications blocked by the browser */
      }
    }
  };
  return {
    /** Ask once, from a user gesture (the opt-in click). */
    requestPermission(): void {
      const N = deps.notification;
      if (N && N.permission === 'default') void N.requestPermission().catch(() => undefined);
    },
    onFrame(frame: ServerFrame): void {
      if (!deps.doc.hidden) return;
      if (frame.t === 'dm_msg' && frame.msg.from !== deps.self()) alert(`New message from @${frame.msg.from}`);
      else if (frame.t === 'contact_request') alert(`@${frame.from} wants to add you`);
      else if (frame.t === 'nudge_in') alert(`@${frame.from} sent you a nudge`);
    },
    stop,
  };
}
export type Attention = ReturnType<typeof createAttention>;

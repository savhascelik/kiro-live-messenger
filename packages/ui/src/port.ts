import type { HostToWebview, WebviewToHost } from '@kiro-live-messenger/protocol';

/** The only boundary between the messenger UI and whatever hosts it. */
export interface HostPort {
  post(msg: WebviewToHost): void;
  subscribe(listener: (msg: HostToWebview) => void): () => void;
}

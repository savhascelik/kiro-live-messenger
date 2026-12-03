import { isHostToWebview, isWebviewToHost } from '@kiro-live-messenger/protocol';
import type { HostToWebview, WebviewToHost } from '@kiro-live-messenger/protocol';
import type { HostPort } from '../port';

export interface VsCodeApiLike {
  postMessage(message: unknown): void;
}
export type MessageTarget = {
  addEventListener(type: 'message', listener: (event: { data: unknown }) => void): void;
  removeEventListener(type: 'message', listener: (event: { data: unknown }) => void): void;
};

/** Wraps acquireVsCodeApi() into a HostPort that validates both directions. */
export function createVsCodePort(api: VsCodeApiLike, target: MessageTarget): HostPort {
  let warned = false;
  return {
    post(msg: WebviewToHost): void {
      if (!isWebviewToHost(msg)) {
        if (!warned) {
          warned = true;
          console.warn('Dropped an invalid outgoing message');
        }
        return;
      }
      api.postMessage(msg);
    },
    subscribe(listener: (msg: HostToWebview) => void): () => void {
      const onMessage = (event: { data: unknown }): void => {
        if (isHostToWebview(event.data)) listener(event.data);
      };
      target.addEventListener('message', onMessage);
      return () => target.removeEventListener('message', onMessage);
    },
  };
}

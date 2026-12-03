import type { ServerFrame } from './relay';
import type { HostToWebview } from './webview';

export interface MappingContext {
  selfHandle: string | null;
  searchQuery(id: string): string;
}

export function serverFrameToWebview(frame: ServerFrame, ctx: MappingContext): HostToWebview[] {
  switch (frame.t) {
    case 'welcome':
    case 'contacts':
      return [{ type: 'net/contacts', contacts: frame.contacts, requestsIn: frame.requestsIn, blocked: frame.blocked }];
    case 'directory':
      return [{ type: 'net/directory', users: frame.users }];
    case 'presence':
      return [{ type: 'net/presence', user: frame.user }];
    case 'contact_request':
      return [{ type: 'net/contactRequest', from: frame.from }];
    case 'dm_msg':
      return [{ type: 'net/message', msg: frame.msg, own: frame.msg.from === ctx.selfHandle }];
    case 'nudge_in':
      return [{ type: 'net/nudge', from: frame.from }];
    case 'search_results':
      return [{ type: 'net/searchResults', query: ctx.searchQuery(frame.id), results: frame.results }];
    case 'error':
      return [{ type: 'net/notice', level: 'error', code: frame.code, retryAfterMs: frame.retryAfterMs }];
    case 'challenge':
    case 'hello_error':
    case 'ack':
    case 'pong':
      return [];
  }
}
import type { UiAction, UiState } from './types';

function without<T extends Record<string, number>>(map: T, key: string): T {
  if (!(key in map)) return map;
  const copy: Record<string, number> = { ...map };
  delete copy[key];
  return copy as T;
}

export function reduceUi(state: UiState, ui: UiAction): UiState {
  switch (ui.type) {
    case 'tab': {
      const unread = ui.tab === 'lounge' ? without(state.net.unread, 'lounge') : state.net.unread;
      return { ...state, view: { ...state.view, tab: ui.tab, chat: null, menuOpen: false }, net: { ...state.net, unread } };
    }
    case 'openChat': {
      const unread = ui.chat === null ? state.net.unread : without(state.net.unread, ui.chat);
      return { ...state, view: { ...state.view, chat: ui.chat }, net: { ...state.net, unread } };
    }
    case 'menu':
      return { ...state, view: { ...state.view, menuOpen: ui.open } };
    case 'dismissSummary':
      return { ...state, summaries: state.summaries.filter((_, i) => i !== ui.index) };
    case 'dismissToast':
      return { ...state, toasts: state.toasts.filter((t) => t.id !== ui.id) };
    case 'clearNotice':
      return { ...state, notice: null };
  }
}

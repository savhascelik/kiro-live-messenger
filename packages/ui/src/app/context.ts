import { createContext, useContext } from 'react';
import type { WebviewToHost } from '@kiro-live-messenger/protocol';
import type { UiAction, UiState } from '../state/types';

export interface AppCtx {
  state: UiState;
  post(msg: WebviewToHost): void;
  dispatch(action: UiAction): void;
}

export const AppContext = createContext<AppCtx | null>(null);

export function useApp(): AppCtx {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('AppContext is missing');
  return ctx;
}

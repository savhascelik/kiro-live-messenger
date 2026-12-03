import { reduceHost } from './reduceHost';
import { reduceUi } from './reduceUi';
import type { Action, UiState } from './types';

export function reducer(state: UiState, action: Action): UiState {
  return action.kind === 'host' ? reduceHost(state, action.msg, action.at) : reduceUi(state, action.ui);
}

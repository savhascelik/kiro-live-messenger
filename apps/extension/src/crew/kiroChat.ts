export interface CommandsLike {
  getCommands(filterInternal?: boolean): PromiseLike<string[]>;
  executeCommand(command: string, ...args: unknown[]): PromiseLike<unknown>;
}

/** Kiro IDE's own chat command: focuses the agent chat and fills the input with `prompt`. */
export const KIRO_FOCUS_CHAT = 'kiroAgent.focusChatInput';
/** Generic VS Code chat command, for hosts without the Kiro agent. */
export const VSCODE_CHAT_OPEN = 'workbench.action.chat.open';

/**
 * Puts `text` into the chat input of this window without sending it. Only commands that
 * `getCommands` reports are executed, and `submit` is always false, so a prompt that came from
 * another window or the panel always waits for the user to press Enter. Rejects when no chat
 * command is available or it failed; the caller then falls back to the clipboard.
 */
export async function openKiroChatInput(cmds: CommandsLike, text: string): Promise<void> {
  const available = new Set(await cmds.getCommands(true));
  if (available.has(KIRO_FOCUS_CHAT)) {
    await cmds.executeCommand(KIRO_FOCUS_CHAT, { prompt: text, clear: true, submit: false });
    return;
  }
  if (available.has(VSCODE_CHAT_OPEN)) {
    await cmds.executeCommand(VSCODE_CHAT_OPEN, { query: text, isPartialQuery: true });
    return;
  }
  throw new Error('no chat command');
}

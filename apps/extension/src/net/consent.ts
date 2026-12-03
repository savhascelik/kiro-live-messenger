export const CONSENT_BUTTON = 'Go online';

export function consentMessage(): string {
  return 'Go online with Kiro Live Messenger?';
}

export function consentDetail(serverUrl: string): string {
  return (
    `This connects to ${serverUrl}. Only your @handle, your public key, your status (Available or Busy), ` +
    'your personal message and the messages you type are sent. Code, prompts, file names and paths never leave ' +
    'this machine. Directory visibility and Nudges stay off until you turn them on.'
  );
}

export interface ConsentDeps {
  serverUrl(): string;
  showModal(message: string, detail: string, button: string): PromiseLike<string | undefined>;
}

/** Resolves true only when the user presses the confirm button of the modal. */
export async function askConsent(deps: ConsentDeps): Promise<boolean> {
  const pick = await deps.showModal(consentMessage(), consentDetail(deps.serverUrl()), CONSENT_BUTTON);
  return pick === CONSENT_BUTTON;
}
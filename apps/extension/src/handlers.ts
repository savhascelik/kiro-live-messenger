import type { Handlers } from './panel/router';
import { SETTING } from './config';
import type { SettingWriter } from './config';
import type { CrewService } from './crew/crewService';
import type { NetService } from './net/netService';
import type { SetupService } from './setup/setupService';
import type { StatusService } from './status/statusService';

export interface HandlerDeps {
  setup: Pick<SetupService, 'install' | 'update' | 'remove'>;
  status: Pick<StatusService, 'setMode'>;
  crew: Pick<CrewService, 'sendPrompt'>;
  net: NetService;
  write: SettingWriter;
  openSettings(): void;
  openExternal(target: 'homepage' | 'repository'): void;
}

/** Connects validated webview messages to the services. Fire and forget: failures stay inside the services. */
export function createHandlers(d: HandlerDeps): Handlers {
  const n = d.net;
  const run = (p: PromiseLike<unknown> | void): void => void Promise.resolve(p).catch(() => undefined);
  return {
    setup: {
      install: () => run(d.setup.install()),
      update: () => run(d.setup.update()),
      remove: () => run(d.setup.remove()),
    },
    status: { setMode: (mode) => run(d.status.setMode(mode)) },
    crew: { sendPrompt: (targetBuddyId, text, mode) => run(d.crew.sendPrompt(targetBuddyId, text, mode)) },
    net: {
      optIn: () => run(n.optIn()),
      signIn: (handle, searchable, allowNudges) => run(n.signIn(handle, searchable, allowNudges)),
      claimHandle: (handle) => run(n.claimHandle(handle)),
      setPrefs: (searchable, allowNudges) => run(n.setPrefs(searchable, allowNudges)),
      setPersonalMessage: (text) => n.setPersonalMessage(text),
      sendDm: (to, text) => n.sendDm(to, text),
      nudge: (to) => n.nudge(to),
      search: (query) => n.search(query),
      contactAdd: (handle) => n.contactAdd(handle),
      contactRespond: (handle, accept) => n.contactRespond(handle, accept),
      contactRemove: (handle) => n.contactRemove(handle),
      block: (handle) => n.block(handle),
      unblock: (handle) => n.unblock(handle),
    },
    settings: {
      set: (key, value) => run(d.write(key === 'sound' ? SETTING.sound : SETTING.notifyKiroFinished, value)),
      setDemo: (value) => run(d.write(SETTING.demoMode, value)),
    },
    openSettings: d.openSettings,
    openExternal: d.openExternal,
  };
}
import fs from 'node:fs';
import os from 'node:os';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { messengerPaths } from '@kiro-live-messenger/crew-core';
import type { HostToWebview } from '@kiro-live-messenger/protocol';
import { CrewService } from '../src/crew/crewService';
import { silentLog, useTempHome } from './helpers';

const t = useTempHome();
let svc: CrewService | null = null;
afterEach(() => void svc?.dispose());

describe('CrewService', () => {
  it('prunes, tails the stream folder and drives the status', async () => {
    const paths = messengerPaths(os.homedir());
    fs.mkdirSync(paths.streamDir, { recursive: true });
    const old = `${paths.streamDir}/sess_old.jsonl`;
    fs.writeFileSync(old, '{}\n');
    fs.utimesSync(old, new Date(0), new Date(0));
    const posts: HostToWebview[] = [];
    const status = { update: vi.fn(), tick: vi.fn(), noteSelfRunning: vi.fn() };
    const watchFolder = vi.fn(() => ({ dispose: vi.fn() }));
    svc = new CrewService({
      homeDir: t.home(), now: Date.now, selfCwd: 'e:\\repo\\app', selfName: 'app', post: (m) => void posts.push(m),
      status, watchFolder, log: silentLog,
    });
    svc.start();
    expect(watchFolder).toHaveBeenCalledWith(paths.streamDir, expect.any(Function));
    await vi.waitFor(() => expect(fs.existsSync(old)).toBe(false));
    const line = (trigger: string, extra: object = {}) =>
      `${JSON.stringify({ v: 1, at: Date.now(), trigger, sessionId: 'sess_a1', cwd: 'e:\\repo\\app', ...extra })}\n`;
    fs.appendFileSync(`${paths.streamDir}/sess_a1.jsonl`, line('SessionStart') + line('UserPromptSubmit', { promptKind: 'user', prompt: 'hi' }));
    svc.notifyChanged();
    await vi.waitFor(() => expect(status.update).toHaveBeenCalledWith(expect.objectContaining({ anyRunning: true })), { timeout: 4000 });
    const snap = posts.filter((p) => p.type === 'crew/snapshot').at(-1);
    expect(snap).toMatchObject({ type: 'crew/snapshot', buddies: [expect.objectContaining({ isSelf: true, running: true })] });
    expect(status.noteSelfRunning).toHaveBeenCalled();
  });
});
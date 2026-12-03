import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { messengerPaths } from '@kiro-live-messenger/crew-core';
import type { HostToWebview } from '@kiro-live-messenger/protocol';
import { CrewService } from '../src/crew/crewService';
import { silentLog, useTempHome } from './helpers';

const t = useTempHome();
const active: CrewService[] = [];
afterEach(() => {
  while (active.length > 0) active.pop()?.dispose();
});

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
    const svc = new CrewService({
      homeDir: t.home(), now: Date.now, selfCwd: 'e:\\repo\\app', selfName: 'app', heartbeatMs: 0,
      post: (m) => void posts.push(m), status, watchFolder, log: silentLog,
    });
    active.push(svc);
    svc.start();
    expect(watchFolder).toHaveBeenCalledWith(paths.streamDir, expect.any(Function), undefined);
    await vi.waitFor(() => expect(fs.existsSync(old)).toBe(false));
    const line = (trigger: string, extra: object = {}) =>
      `${JSON.stringify({ v: 1, at: Date.now(), trigger, sessionId: 'sess_a1', cwd: 'e:\\repo\\app', ...extra })}\n`;
    fs.appendFileSync(`${paths.streamDir}/sess_a1.jsonl`, line('SessionStart') + line('UserPromptSubmit', { promptKind: 'user', prompt: 'hi' }));
    svc.notifyChanged();
    await vi.waitFor(() => expect(status.update).toHaveBeenCalledWith(expect.objectContaining({ anyRunning: true, windowRunning: true })), { timeout: 4000 });
    const snap = posts.filter((p) => p.type === 'crew/snapshot').at(-1);
    expect(snap).toMatchObject({ type: 'crew/snapshot', buddies: [expect.objectContaining({ isSelf: true, running: true })] });
    expect(status.noteSelfRunning).toHaveBeenCalled();
  });

  it('discovers multiple open Kiro windows immediately and dispatches chat & CLI prompts across windows', async () => {
    const dirA = path.join(t.home(), 'proj-alpha');
    const dirB = path.join(t.home(), 'proj-beta');
    fs.mkdirSync(dirA, { recursive: true });
    fs.mkdirSync(dirB, { recursive: true });
    const postsA: HostToWebview[] = [];
    const postsB: HostToWebview[] = [];
    const openedInB: string[] = [];
    const copiedInB: string[] = [];
    const infoInB: string[] = [];
    const runCli = vi.fn(async (_cwd: string, q: string) => ({ ok: true as const, text: `CLI answered: ${q}` }));
    let chatCmdWorks = true;

    const svcA = new CrewService({
      homeDir: t.home(), now: Date.now, selfCwd: dirA, selfName: 'proj-alpha', windowId: 'winA', heartbeatMs: 0,
      post: (m) => void postsA.push(m), runCli,
      status: { update: vi.fn(), tick: vi.fn(), noteSelfRunning: vi.fn() },
      watchFolder: () => ({ dispose: vi.fn() }), log: silentLog,
    });
    const svcB = new CrewService({
      homeDir: t.home(), now: Date.now, selfCwd: dirB, selfName: 'proj-beta', windowId: 'winB', heartbeatMs: 0,
      post: (m) => void postsB.push(m),
      openChatInput: async (q) => {
        if (!chatCmdWorks) throw new Error('command missing');
        openedInB.push(q);
      },
      copyClipboard: async (q) => void copiedInB.push(q),
      showInfo: async (m) => void infoInB.push(m),
      status: { update: vi.fn(), tick: vi.fn(), noteSelfRunning: vi.fn() },
      watchFolder: () => ({ dispose: vi.fn() }), log: silentLog,
    });
    active.push(svcA, svcB);
    svcA.start();
    svcB.start();
    svcA.notifyChanged();

    const snapA = postsA.filter((p) => p.type === 'crew/snapshot').at(-1);
    const betaBuddy = snapA?.type === 'crew/snapshot' ? snapA.buddies.find((b) => !b.isSelf) : undefined;
    expect(betaBuddy).toMatchObject({ displayName: 'Kiro @ proj-beta', status: 'online' });

    // Send prompt in 'chat' mode from Window A -> Window B opens in Kiro chat input & sends ack back to Window A!
    await svcA.sendPrompt(betaBuddy!.id, 'Add unit tests for auth', 'chat');
    svcB.notifyChanged();
    await vi.waitFor(() => {
      svcA.notifyChanged();
      expect(openedInB).toEqual(['Add unit tests for auth']);
      expect(postsA).toContainEqual(expect.objectContaining({
        type: 'crew/promptMessage', buddyId: betaBuddy!.id, role: 'system', text: expect.stringContaining('Opened in Kiro chat input'),
      }));
    });
    expect(postsB).toContainEqual(expect.objectContaining({
      type: 'crew/promptMessage', from: 'Kiro @ proj-alpha', text: 'Add unit tests for auth', role: 'user',
    }));

    // Fallback when workbench.action.chat.open is unavailable -> copies to clipboard & shows message!
    chatCmdWorks = false;
    await svcA.sendPrompt(betaBuddy!.id, 'Fallback prompt text', 'chat');
    svcB.notifyChanged();
    await vi.waitFor(() => {
      expect(copiedInB).toEqual(['Fallback prompt text']);
      expect(infoInB).toContain('Prompt copied to clipboard — paste in Kiro chat');
    });

    // Ask Kiro CLI ('cli' mode) -> spawns CLI in beta's cwd and posts assistant reply!
    await svcA.sendPrompt(betaBuddy!.id, 'Explain architecture', 'cli');
    expect(runCli).toHaveBeenCalledWith(dirB, 'Explain architecture', 30_000);
    expect(postsA).toContainEqual(expect.objectContaining({
      type: 'crew/promptMessage', buddyId: betaBuddy!.id, role: 'assistant', text: 'CLI answered: Explain architecture',
    }));
  });
});

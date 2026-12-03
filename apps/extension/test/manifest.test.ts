import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SETTING } from '../src/config';

const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
  main: string;
  engines: { vscode: string };
  activationEvents: string[];
  contributes: {
    viewsContainers: { activitybar: { id: string }[] };
    views: Record<string, { id: string; type: string }[]>;
    commands: { command: string }[];
    configuration: { properties: Record<string, { default: unknown; scope: string }> };
  };
};

describe('manifest', () => {
  it('declares the view, activation and entry point', () => {
    expect(pkg.main).toBe('./dist/extension.cjs');
    expect(pkg.engines.vscode).toBe('^1.100.0');
    expect(pkg.activationEvents).toEqual(['onStartupFinished']);
    expect(pkg.contributes.viewsContainers.activitybar[0]?.id).toBe('kiroLiveMessenger');
    expect(pkg.contributes.views['kiroLiveMessenger']?.[0]).toMatchObject({ id: 'kiroLiveMessenger.panel', type: 'webview' });
  });

  it('contributes every command', () => {
    const ids = pkg.contributes.commands.map((c) => c.command);
    for (const c of ['open', 'setStatus', 'installHook', 'updateHook', 'removeHook', 'goOnline', 'goOffline', 'toggleDemo', 'resetIdentity', 'openWebsite']) {
      expect(ids).toContain(`kiroLiveMessenger.${c}`);
    }
  });

  it('has application-scoped settings with safe defaults matching the code', () => {
    const p = pkg.contributes.configuration.properties;
    expect(Object.keys(p)).toHaveLength(Object.keys(SETTING).length);
    for (const key of Object.values(SETTING)) expect(p[`kiroLiveMessenger.${key}`]?.scope).toBe('application');
    expect(p['kiroLiveMessenger.network.enabled']?.default).toBe(false);
    expect(p['kiroLiveMessenger.network.searchable']?.default).toBe(false);
    expect(p['kiroLiveMessenger.network.allowNudges']?.default).toBe(false);
    expect(p['kiroLiveMessenger.status.mode']?.default).toBe('auto');
    expect(p['kiroLiveMessenger.network.serverUrl']?.default).toBe('wss://livemessenger.flownie.com/ws');
  });
});
import { describe, expect, it } from 'vitest';
import { SETTING, readSettings, writeMode } from '../src/config';
import { resolveDemoActive } from '../src/demo';

const get = (values: Record<string, unknown>) => (key: string) => values[key];

describe('readSettings', () => {
  it('defaults keep the network off and personalMessage empty', () => {
    const s = readSettings(get({}));
    expect(s).toMatchObject({ mode: 'auto', personalMessage: '', sound: true, notifyKiroFinished: true, demoMode: 'auto', invalidServerUrl: false });
    expect(s.network).toEqual({ enabled: false, serverUrl: 'wss://livemessenger.flownie.com/ws', searchable: false, allowNudges: false });
    expect(readSettings(get({ [SETTING.personalMessage]: '  shipping  ' })).personalMessage).toBe('shipping');
    expect(readSettings(get({ [SETTING.personalMessage]: 'https://evil.example' })).personalMessage).toBe('');
  });

  it('falls back on invalid values and flags a bad URL', () => {
    const s = readSettings(get({
      [SETTING.mode]: 'loud', [SETTING.demoMode]: 7, [SETTING.networkEnabled]: 'yes',
      [SETTING.serverUrl]: 'http://evil.example', [SETTING.sound]: null,
    }));
    expect(s.mode).toBe('auto');
    expect(s.demoMode).toBe('auto');
    expect(s.network.enabled).toBe(false);
    expect(s.network.serverUrl).toBe('wss://livemessenger.flownie.com/ws');
    expect(s.invalidServerUrl).toBe(true);
    expect(s.sound).toBe(true);
  });

  it('accepts wss and local ws URLs', () => {
    expect(readSettings(get({ [SETTING.serverUrl]: 'ws://127.0.0.1:8080/ws' })).network.serverUrl).toBe('ws://127.0.0.1:8080/ws');
    expect(readSettings(get({ [SETTING.serverUrl]: 'ws://example.com/ws' })).invalidServerUrl).toBe(true);
  });

  it('writes the mode setting', async () => {
    const writes: unknown[][] = [];
    await writeMode(async (k, v) => void writes.push([k, v]), 'busy');
    expect(writes).toEqual([['status.mode', 'busy']]);
  });
});

describe('resolveDemoActive', () => {
  it('follows the mode and the install status', () => {
    expect(resolveDemoActive('on', 'current')).toBe(true);
    expect(resolveDemoActive('off', 'missing')).toBe(false);
    expect(resolveDemoActive('auto', 'missing')).toBe(true);
    expect(resolveDemoActive('auto', 'outdated')).toBe(false);
    expect(resolveDemoActive('auto', 'current')).toBe(false);
  });
});
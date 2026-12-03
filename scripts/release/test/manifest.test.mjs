import { describe, expect, it } from 'vitest';
import { checkManifest, toShippingManifest } from '../manifest.mjs';
const dev = {
  name: '@kiro-live-messenger/extension',
  private: true,
  type: 'module',
  scripts: { build: 'x' },
  dependencies: { a: '1' },
  devDependencies: { b: '1' },
  main: './dist/extension.cjs',
  engines: { vscode: '^1.100.0' },
  activationEvents: ['onStartupFinished'],
  contributes: { commands: [] },
  capabilities: { untrustedWorkspaces: { supported: 'limited' } },
};
describe('toShippingManifest', () => {
  it('sets the store fields and copies the runtime fields', () => {
    const m = toShippingManifest(dev);
    expect(m.name).toBe('kiro-live-messenger');
    expect(m.publisher).toBe('savhascelik');
    expect(m.homepage).toBe('https://livemessenger.flownie.com');
    expect(m.repository.url).toBe('https://github.com/savhascelik/kiro-live-messenger.git');
    expect(m.main).toBe('./dist/extension.cjs');
    expect(m.engines).toEqual({ vscode: '^1.100.0' });
  });
  it('drops private, type, scripts and dependency fields', () => {
    const m = toShippingManifest(dev);
    for (const key of ['private', 'type', 'scripts', 'dependencies', 'devDependencies']) expect(m).not.toHaveProperty(key);
    expect(checkManifest(m)).toEqual([]);
  });
  it('reports problems for a bad manifest', () => {
    expect(checkManifest({ ...toShippingManifest(dev), publisher: 'x', scripts: {} })).toEqual([
      'manifest.publisher',
      'manifest.scripts must not be present',
    ]);
  });
});
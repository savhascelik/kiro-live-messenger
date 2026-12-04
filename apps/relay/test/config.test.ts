import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from '../src/config';

describe('loadConfig', () => {
  it('uses defaults', () => {
    const c = loadConfig({});
    expect(c).toMatchObject({ port: 8080, host: '0.0.0.0', trustProxy: false, requireClientAgent: false, logLevel: 'info' });
    expect(c.showcaseDir).toBe(resolve('./public'));
    expect(c.allowedOrigins).toContain('https://livemessenger.flownie.com');
  });
  it('reads valid values', () => {
    const c = loadConfig({ PORT: '0', HOST: '127.0.0.1', TRUST_PROXY: '1', LOG_LEVEL: 'warn', ALLOWED_ORIGINS: 'https://a.example, http://localhost:3000', RELAY_DATA_DIR: 'x' });
    expect(c).toMatchObject({ port: 0, host: '127.0.0.1', trustProxy: true, logLevel: 'warn', allowedOrigins: ['https://a.example', 'http://localhost:3000'] });
    expect(c.dataDir).toBe(resolve('x'));
  });
  it('reads REQUIRE_CLIENT_AGENT as 0 or 1', () => {
    expect(loadConfig({ REQUIRE_CLIENT_AGENT: '1' }).requireClientAgent).toBe(true);
    expect(loadConfig({ REQUIRE_CLIENT_AGENT: '0' }).requireClientAgent).toBe(false);
    expect(loadConfig({ REQUIRE_CLIENT_AGENT: '' }).requireClientAgent).toBe(false);
  });
  it('rejects bad values with the variable name', () => {
    const bad: Array<[string, string]> = [['PORT', '70000'], ['PORT', 'abc'], ['TRUST_PROXY', '2'], ['REQUIRE_CLIENT_AGENT', 'yes'], ['LOG_LEVEL', 'debug'], ['ALLOWED_ORIGINS', 'ftp://x'], ['ALLOWED_ORIGINS', 'https://a.example/path']];
    for (const [k, v] of bad) {
      expect(() => loadConfig({ [k]: v })).toThrow(ConfigError);
      expect(() => loadConfig({ [k]: v })).toThrow(`config error: ${k}`);
    }
  });
});
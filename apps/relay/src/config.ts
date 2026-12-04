import { resolve } from 'node:path';

export interface RelayConfig {
  port: number;
  host: string;
  showcaseDir: string;
  dataDir: string;
  allowedOrigins: string[];
  trustProxy: boolean;
  /** Refuse Origin-less `/ws` clients that are not the extension (`REQUIRE_CLIENT_AGENT=1`). */
  requireClientAgent: boolean;
  logLevel: 'info' | 'warn' | 'error';
}

export class ConfigError extends Error {
  constructor(
    readonly variable: string,
    reason: string,
  ) {
    super(`config error: ${variable} ${reason}`);
  }
}

export const DEFAULT_ORIGINS = ['https://livemessenger.flownie.com', 'http://localhost:8080', 'http://127.0.0.1:8080'];
const ORIGIN = /^https?:\/\/[A-Za-z0-9.-]+(:\d{1,5})?$/;

export function defaultConfig(): RelayConfig {
  return {
    port: 8080,
    host: '0.0.0.0',
    showcaseDir: resolve('./public'),
    dataDir: resolve('./.data'),
    allowedOrigins: [...DEFAULT_ORIGINS],
    trustProxy: false,
    requireClientAgent: false,
    logLevel: 'info',
  };
}

export function loadConfig(env: Record<string, string | undefined>): RelayConfig {
  const cfg = defaultConfig();
  const get = (name: string) => (env[name] !== undefined && env[name] !== '' ? env[name] : undefined);
  const port = get('PORT');
  if (port !== undefined) {
    if (!/^\d{1,5}$/.test(port) || Number(port) > 65535) throw new ConfigError('PORT', 'must be an integer 0..65535');
    cfg.port = Number(port);
  }
  cfg.host = get('HOST') ?? cfg.host;
  cfg.showcaseDir = resolve(get('SHOWCASE_DIR') ?? './public');
  cfg.dataDir = resolve(get('RELAY_DATA_DIR') ?? './.data');
  const origins = get('ALLOWED_ORIGINS');
  if (origins !== undefined) {
    const list = origins.split(',').map((o) => o.trim());
    const bad = list.find((o) => !ORIGIN.test(o));
    if (bad !== undefined || list.length === 0) throw new ConfigError('ALLOWED_ORIGINS', 'must be a comma list of http(s)://host[:port]');
    cfg.allowedOrigins = list;
  }
  const proxy = get('TRUST_PROXY');
  if (proxy !== undefined) {
    if (proxy !== '0' && proxy !== '1') throw new ConfigError('TRUST_PROXY', 'must be 0 or 1');
    cfg.trustProxy = proxy === '1';
  }
  const agent = get('REQUIRE_CLIENT_AGENT');
  if (agent !== undefined) {
    if (agent !== '0' && agent !== '1') throw new ConfigError('REQUIRE_CLIENT_AGENT', 'must be 0 or 1');
    cfg.requireClientAgent = agent === '1';
  }
  const level = get('LOG_LEVEL');
  if (level !== undefined) {
    if (level !== 'info' && level !== 'warn' && level !== 'error') throw new ConfigError('LOG_LEVEL', 'must be info, warn or error');
    cfg.logLevel = level;
  }
  return cfg;
}
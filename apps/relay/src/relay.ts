import { existsSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import type { BucketConfig } from '@kiro-live-messenger/protocol';
import { defaultConfig } from './config';
import type { RelayConfig } from './config';
import { Hub } from './hub/hub';
import { createHttpServer } from './http/server';
import { createLogger } from './log';
import type { Logger } from './log';
import { FileStore } from './store/fileStore';
import type { Store } from './store/types';
import { Connection } from './ws/connection';
import type { ConnectionOptions } from './ws/connection';
import { createUpgradeHandler } from './ws/upgrade';

export interface RelayDeps {
  logger?: Logger;
  store?: Store;
  connectRate?: BucketConfig;
  connection?: ConnectionOptions;
}

export interface RunningRelay {
  port: number;
  close(): Promise<void>;
}

export async function startRelay(overrides: Partial<RelayConfig> = {}, deps: RelayDeps = {}): Promise<RunningRelay> {
  const config = { ...defaultConfig(), ...overrides };
  const logger = deps.logger ?? createLogger(config.logLevel);
  const store = deps.store ?? new FileStore(config.dataDir, logger);
  const hub = new Hub({ store, logger });
  const server = createHttpServer({
    showcaseDir: config.showcaseDir,
    allowedOrigins: config.allowedOrigins,
    connectionCount: () => hub.connectionCount(),
  });
  const upgrade = createUpgradeHandler(
    {
      allowedOrigins: config.allowedOrigins,
      trustProxy: config.trustProxy,
      requireClientAgent: config.requireClientAgent,
      connectRate: deps.connectRate,
      onSocket: (ws, ip) => {
        logger.log('info', 'conn_open', { ip: logger.ipHash(ip), n: hub.connectionCount() + 1 });
        const conn = new Connection(
          ws,
          logger,
          {
            onHello: (c, frame) => void (hub.hello(c, frame, c.nonce) && (c.ready = true)),
            onFrame: (c, frame) => hub.handle(c, frame),
            onClose: (c) => hub.close(c),
          },
          deps.connection,
        );
        ws.on('close', (code) => logger.log('info', 'conn_close', { code, conn: conn.ready }));
      },
    },
    logger,
  );
  server.on('upgrade', upgrade.handle);
  if (!existsSync(config.showcaseDir)) logger.log('warn', 'showcase_missing');
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(config.port, config.host, resolve);
  });
  const port = (server.address() as AddressInfo).port;
  logger.log('info', 'listening', { port });
  return {
    port,
    async close() {
      upgrade.close();
      hub.dispose();
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await store.flush();
    },
  };
}
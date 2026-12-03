import { mkdirSync } from 'node:fs';
import { ConfigError, loadConfig } from './config';
import { createLogger } from './log';
import { startRelay } from './relay';

async function main(): Promise<void> {
  let config;
  try {
    config = loadConfig(process.env);
    mkdirSync(config.dataDir, { recursive: true });
  } catch (error) {
    const text = error instanceof ConfigError ? error.message : 'config error: RELAY_DATA_DIR cannot be created';
    process.stderr.write(`${text}\n`);
    process.exit(1);
  }
  const logger = createLogger(config.logLevel);
  process.on('uncaughtException', (error) => {
    logger.log('error', 'uncaught', { name: error.name });
    process.exit(1);
  });
  process.on('unhandledRejection', () => logger.log('error', 'uncaught', { name: 'unhandledRejection' }));
  const relay = await startRelay(config, { logger });
  const stop = () => void relay.close().then(() => process.exit(0));
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

void main();
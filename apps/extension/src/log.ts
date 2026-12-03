export interface LogSink {
  info(message: string): void;
  warn(message: string): void;
  error(message: string): void;
}

export type LogFields = Record<string, string | number | boolean>;

export interface Logger {
  info(event: string, fields?: LogFields): void;
  warn(event: string, fields?: LogFields): void;
  error(event: string, fields?: LogFields): void;
}

function line(event: string, fields?: LogFields): string {
  if (!fields) return event;
  const parts = Object.entries(fields).map(([k, v]) => `${k}=${String(v)}`);
  return parts.length ? `${event} ${parts.join(' ')}` : event;
}

/** Logs event codes and counts only. Callers never pass prompts, chat text or paths. */
export function createLogger(sink: LogSink): Logger {
  return {
    info: (event, fields) => sink.info(line(event, fields)),
    warn: (event, fields) => sink.warn(line(event, fields)),
    error: (event, fields) => sink.error(line(event, fields)),
  };
}
import { SieveConfig } from '../types';

let logLevel: string = 'info';

export function initLogger(config: SieveConfig): void {
  logLevel = config.logLevel || 'info';
}

function log(level: string, ...args: any[]): void {
  if (level === 'debug' && logLevel !== 'debug') return;
  const prefix = `[${new Date().toISOString()}] [${level.toUpperCase()}]`;
  process.stderr.write(`${prefix} ${args.join(' ')}\n`);
}

export const getLogger = () => ({
  info: (...args: any[]) => log('info', ...args),
  warn: (...args: any[]) => log('warn', ...args),
  error: (...args: any[]) => log('error', ...args),
  debug: (...args: any[]) => log('debug', ...args),
});

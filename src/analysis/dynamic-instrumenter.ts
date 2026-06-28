import { getLogger } from '../utils/logger';
import { SieveConfig, UsageRecord } from '../types';
import { DatabaseManager } from '../db/database';
import { generateId } from '../utils/helpers';

export class DynamicInstrumenter {
  private config: SieveConfig;
  private db: DatabaseManager;
  private originalRequire: typeof require;
  private hooks: Map<string, Set<string>> = new Map();

  constructor(config: SieveConfig, db: DatabaseManager) {
    this.config = config;
    this.db = db;
    this.originalRequire = require;
  }

  install(): void {
    if (!this.config.dynamicAnalysis) {
      getLogger().info('Dynamic analysis is disabled');
      return;
    }

    getLogger().info('Installing dynamic instrumentation hooks');

    const self = this;
    const Module = require('module');
    const originalResolve = Module._resolveFilename;

    Module._resolveFilename = function (request: string, parent: any, isMain: boolean, options?: any) {
      const resolved = originalResolve.call(this, request, parent, isMain, options);
      return resolved;
    };

    const proxyHandler: ProxyHandler<typeof require> = {
      apply(target: any, thisArg: any, args: any[]) {
        const [request] = args;
        const stack = new Error().stack || '';
        const callerFile = stack.split('\n')[2]?.trim() || 'unknown';

        if (self.hooks.has(request)) {
          const symbols = self.hooks.get(request)!;
          for (const symName of symbols) {
            const record: UsageRecord = {
              id: generateId(),
              symbolId: symName,
              timestamp: new Date().toISOString(),
              callStack: stack,
              context: callerFile,
            };
          }
        }

        return Reflect.apply(target, thisArg, args);
      },
    };

    (global as any).__sieve_require = new Proxy(this.originalRequire, proxyHandler);
    getLogger().info('Dynamic instrumentation hooks installed');
  }

  uninstall(): void {
    if (!this.config.dynamicAnalysis) return;
    getLogger().info('Uninstalling dynamic instrumentation hooks');
    (global as any).__sieve_require = this.originalRequire;
  }

  trackSymbol(modulePath: string, symbolName: string): void {
    if (!this.hooks.has(modulePath)) {
      this.hooks.set(modulePath, new Set());
    }
    this.hooks.get(modulePath)!.add(symbolName);
  }

  async runWithTracking(testScript?: string): Promise<void> {
    if (!this.config.dynamicAnalysis) return;

    getLogger().info('Running dynamic analysis...');

    if (testScript && require('fs').existsSync(testScript)) {
      try {
        const Module = require('module');
        const originalRequire = Module.prototype.require;
        const self = this;

        Module.prototype.require = function (id: string) {
          const result = originalRequire.call(this, id);
          return result;
        };

        require(testScript);
        Module.prototype.require = originalRequire;
      } catch (err: any) {
        getLogger().warn(`Dynamic analysis script failed: ${err.message}`);
      }
    }

    getLogger().info('Dynamic analysis complete');
  }
}

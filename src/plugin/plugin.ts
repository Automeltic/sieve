import { SieveConfig, PluginRule, RuleResult, RuleContext, Symbol } from '../types';
import { getLogger } from '../utils/logger';
import path from 'path';
import fs from 'fs';

export class PluginManager {
  private config: SieveConfig;
  private rules: Map<string, PluginRule> = new Map();

  constructor(config: SieveConfig) {
    this.config = config;
  }

  loadPlugins(): void {
    const pluginNames = this.config.plugins || [];
    for (const pluginName of pluginNames) {
      try {
        const pluginPath = require.resolve(pluginName, { paths: [process.cwd()] });
        const pluginModule = require(pluginPath);
        const plugin = pluginModule.default || pluginModule;

        if (typeof plugin === 'function') {
          const rule = plugin();
          if (this.isValidRule(rule)) {
            this.rules.set(rule.name, rule);
            getLogger().info(`Loaded plugin rule: ${rule.name} v${rule.version}`);
          }
        } else if (plugin.rules) {
          for (const rule of plugin.rules) {
            if (this.isValidRule(rule)) {
              this.rules.set(rule.name, rule);
              getLogger().info(`Loaded plugin rule: ${rule.name} v${rule.version}`);
            }
          }
        }
      } catch (err: any) {
        getLogger().warn(`Failed to load plugin "${pluginName}": ${err.message}`);
      }
    }

    this.loadLocalPlugins();
  }

  private loadLocalPlugins(): void {
    const pluginsDir = path.resolve(process.cwd(), 'sieve-plugins');
    if (!fs.existsSync(pluginsDir)) return;

    try {
      const entries = fs.readdirSync(pluginsDir);
      for (const entry of entries) {
        if (entry.endsWith('.js') || entry.endsWith('.ts')) {
          try {
            const pluginPath = path.resolve(pluginsDir, entry);
            const pluginModule = require(pluginPath);
            const plugin = pluginModule.default || pluginModule;

            if (typeof plugin === 'function') {
              const rule = plugin();
              if (this.isValidRule(rule)) {
                this.rules.set(rule.name, rule);
                getLogger().info(`Loaded local plugin rule: ${rule.name}`);
              }
            }
          } catch (err: any) {
            getLogger().warn(`Failed to load local plugin "${entry}": ${err.message}`);
          }
        }
      }
    } catch (err: any) {
      getLogger().warn(`Failed to read plugins directory: ${err.message}`);
    }
  }

  private isValidRule(rule: any): rule is PluginRule {
    return (
      rule &&
      typeof rule.name === 'string' &&
      typeof rule.version === 'string' &&
      typeof rule.visit === 'function'
    );
  }

  registerRule(rule: PluginRule): void {
    this.rules.set(rule.name, rule);
    getLogger().info(`Registered rule: ${rule.name}`);
  }

  runRules(ast: any, filePath: string, content: string, symbols: Symbol[]): RuleResult[] {
    const results: RuleResult[] = [];
    const symbolTable = new Map<string, Symbol>();
    for (const sym of symbols) {
      symbolTable.set(sym.name, sym);
    }

    const context: RuleContext = {
      symbolTable,
      fileContent: content,
      ast,
    };

    for (const [, rule] of this.rules) {
      try {
        const ruleResults = rule.visit(ast, filePath, context);
        results.push(...ruleResults);
      } catch (err: any) {
        getLogger().warn(`Rule "${rule.name}" failed on ${filePath}: ${err.message}`);
      }
    }

    return results;
  }

  getRules(): PluginRule[] {
    return Array.from(this.rules.values());
  }
}

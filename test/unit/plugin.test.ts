import { describe, it, expect } from 'vitest';
import { PluginManager } from '../../src/plugin/plugin';
import { SieveConfig, PluginRule, RuleResult, RuleContext } from '../../src/types';

describe('PluginManager', () => {
  const config: SieveConfig = {
    include: [],
    exclude: [],
    dynamicAnalysis: false,
    output: 'text',
    dbPath: '/tmp/test.db',
    uiPort: 3000,
    logLevel: 'info',
    plugins: [],
    ignorePatterns: [],
    threshold: 0,
    telemetry: false,
  };

  it('registerRule adds a rule', () => {
    const pm = new PluginManager(config);
    const rule: PluginRule = {
      name: 'test-rule',
      version: '1.0.0',
      description: 'A test rule',
      visit: (node: any, filePath: string, context: RuleContext) => {
        return [];
      },
    };
    pm.registerRule(rule);
    expect(pm.getRules().length).toBe(1);
    expect(pm.getRules()[0].name).toBe('test-rule');
  });

  it('runRules returns results from registered rules', () => {
    const pm = new PluginManager(config);
    const rule: PluginRule = {
      name: 'detect-foo',
      version: '1.0.0',
      description: 'Detects foo',
      visit: (node: any, filePath: string, context: RuleContext) => {
        const results: RuleResult[] = [];
        if (context.fileContent.includes('foo')) {
          results.push({
            type: 'custom',
            symbolName: 'foo',
            filePath,
            lineNumber: 1,
            reason: 'Found foo which is deprecated',
            confidence: 0.7,
          });
        }
        return results;
      },
    };
    pm.registerRule(rule);

    const ast = { type: 'Program', body: [] };
    const results = pm.runRules(ast, '/test/file.ts', 'const foo = 1;', []);
    expect(results.length).toBe(1);
    expect(results[0].reason).toContain('foo');
  });

  it('runRules returns empty for non-matching content', () => {
    const pm = new PluginManager(config);
    const rule: PluginRule = {
      name: 'detect-foo',
      version: '1.0.0',
      description: 'Detects foo',
      visit: (node: any, filePath: string, context: RuleContext) => {
        if (context.fileContent.includes('foo')) {
          return [{ type: 'custom', filePath, lineNumber: 1, reason: 'Found foo', confidence: 0.7 }];
        }
        return [];
      },
    };
    pm.registerRule(rule);

    const results = pm.runRules({ type: 'Program', body: [] }, '/test/file.ts', 'const bar = 2;', []);
    expect(results.length).toBe(0);
  });
});

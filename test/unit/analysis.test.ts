import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { StaticAnalyzer } from '../../src/analysis/static-analyzer';
import { DatabaseManager } from '../../src/db/database';
import { PluginManager } from '../../src/plugin/plugin';
import { SieveConfig } from '../../src/types';
import path from 'path';
import fs from 'fs';
import os from 'os';

describe('StaticAnalyzer', () => {
  const testDir = path.join(os.tmpdir(), 'sieve-test-analysis-' + Date.now());
  const testDbPath = path.join(os.tmpdir(), 'sieve-test-analysis-db-' + Date.now() + '.db');

  const config: SieveConfig = {
    include: ['**/*.ts', '**/*.js'],
    exclude: ['node_modules'],
    dynamicAnalysis: false,
    output: 'text',
    dbPath: testDbPath,
    uiPort: 3000,
    logLevel: 'info',
    plugins: [],
    ignorePatterns: [],
    threshold: 0,
    telemetry: false,
  };

  beforeEach(() => {
    fs.mkdirSync(testDir, { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(testDir, { recursive: true, force: true });
    if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);
  });

  it('detects unused exports', async () => {
    fs.writeFileSync(
      path.join(testDir, 'index.ts'),
      `export function usedFunc() { return 1; }\nexport function unusedFunc() { return 2; }\n`,
    );
    fs.writeFileSync(
      path.join(testDir, 'main.ts'),
      `import { usedFunc } from './index';\nconsole.log(usedFunc());\n`,
    );

    const db = new DatabaseManager(config);
    const pm = new PluginManager(config);
    const analyzer = new StaticAnalyzer(config, db, pm);

    const result = await analyzer.analyze(testDir);

    const unusedExports = result.suggestions.filter(s => s.suggestionType === 'unused-export');
    expect(unusedExports.length).toBeGreaterThanOrEqual(1);
    expect(unusedExports.some(s => s.reason.includes('unusedFunc'))).toBe(true);

    db.close();
  });

  it('detects unused imports', async () => {
    fs.writeFileSync(
      path.join(testDir, 'utils.ts'),
      `export const helper = () => 'help';\nexport const other = () => 'other';\n`,
    );
    fs.writeFileSync(
      path.join(testDir, 'app.ts'),
      `import { helper, other } from './utils';\nconsole.log(helper());\n`,
    );

    const db = new DatabaseManager(config);
    const pm = new PluginManager(config);
    const analyzer = new StaticAnalyzer(config, db, pm);

    const result = await analyzer.analyze(testDir);

    const unusedImports = result.suggestions.filter(s => s.suggestionType === 'unused-import');
    expect(unusedImports.some(s => s.reason.includes('other'))).toBe(true);

    db.close();
  });

  it('detects redundant dependencies', async () => {
    fs.writeFileSync(
      path.join(testDir, 'package.json'),
      JSON.stringify({
        dependencies: {
          express: '^4.18.0',
          lodash: '^4.17.0',
        },
      }),
    );
    fs.writeFileSync(
      path.join(testDir, 'index.js'),
      `const express = require('express');\nconst app = express();\n`,
    );

    const db = new DatabaseManager(config);
    const pm = new PluginManager(config);
    const analyzer = new StaticAnalyzer(config, db, pm);

    const result = await analyzer.analyze(testDir);

    const redundantDeps = result.suggestions.filter(s => s.suggestionType === 'redundant-dep');
    expect(redundantDeps.some(s => s.reason.includes('lodash'))).toBe(true);

    db.close();
  });

  it('handles empty project', async () => {
    const db = new DatabaseManager(config);
    const pm = new PluginManager(config);
    const analyzer = new StaticAnalyzer(config, db, pm);

    const result = await analyzer.analyze(testDir);
    expect(result.run.totalFiles).toBe(0);
    expect(result.suggestions.length).toBe(0);

    db.close();
  });
});

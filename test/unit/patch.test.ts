import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { PatchManager } from '../../src/patch/patch-manager';
import { DatabaseManager } from '../../src/db/database';
import { SieveConfig } from '../../src/types';
import path from 'path';
import fs from 'fs';
import os from 'os';

describe('PatchManager', () => {
  const testDir = path.join(os.tmpdir(), 'sieve-test-patch-' + Date.now());
  const testDbPath = path.join(os.tmpdir(), 'sieve-test-patch-db-' + Date.now() + '.db');

  const config: SieveConfig = {
    include: [],
    exclude: [],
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

  let db: DatabaseManager;
  let patchManager: PatchManager;
  let projectId: string;
  let runId: string;
  let fileId: string;

  beforeEach(() => {
    fs.mkdirSync(testDir, { recursive: true });
    db = new DatabaseManager(config);
    patchManager = new PatchManager(config, db);
    projectId = db.createProject(testDir, config);
    runId = db.createAnalysisRun(projectId, config);
    fileId = db.upsertFile(projectId, 'src/test.ts', 'hash');

    db.addSuggestion({
      id: 'sug-1',
      analysisRunId: runId,
      fileId,
      symbolId: null,
      suggestionType: 'unused-import',
      reason: 'Unused import',
      diffPreview: '- import { something } from "module"',
      confidence: 0.95,
      isApplied: false,
    });
  });

  afterEach(() => {
    db.close();
    fs.rmSync(testDir, { recursive: true, force: true });
    if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);
  });

  it('creates a patch', async () => {
    const result = await patchManager.createPatch(testDir, ['sug-1'], runId);
    expect(result.patchId).toBeDefined();
    expect(result.branchName).toContain('sieve/cleanup-');
  });

  it('dryRun returns diff preview', async () => {
    const testFile = path.join(testDir, 'src/test.ts');
    fs.mkdirSync(path.dirname(testFile), { recursive: true });
    fs.writeFileSync(testFile, 'import { something } from "module";\nconsole.log("hello");\n');

    const result = await patchManager.createPatch(testDir, ['sug-1'], runId);
    const diff = await patchManager.dryRun(result.patchId, testDir);
    expect(diff).toBeDefined();
  });

  it('throws for non-existent patch', async () => {
    await expect(patchManager.applyPatch('nonexistent', testDir)).rejects.toThrow();
  });
});

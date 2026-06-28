import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { DatabaseManager } from '../../src/db/database';
import { SieveConfig } from '../../src/types';
import path from 'path';
import fs from 'fs';
import os from 'os';

describe('DatabaseManager', () => {
  const testDbPath = path.join(os.tmpdir(), 'sieve-test-db-' + Date.now() + '.db');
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

  beforeEach(() => {
    db = new DatabaseManager(config);
  });

  afterEach(() => {
    db.close();
    if (fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);
  });

  it('creates project and returns id', () => {
    const id = db.createProject('/test/project', config);
    expect(typeof id).toBe('string');
    expect(id.length).toBeGreaterThan(0);
  });

  it('getProject returns null for unknown project', () => {
    const project = db.getProject('/nonexistent');
    expect(project).toBeNull();
  });

  it('getProject returns project after creation', () => {
    const id = db.createProject('/test/project', config);
    const project = db.getProject('/test/project');
    expect(project).not.toBeNull();
    expect(project!.id).toBe(id);
  });

  it('upsertFile creates and updates files', () => {
    const projectId = db.createProject('/test', config);
    const fileId = db.upsertFile(projectId, 'src/index.ts', 'hash1');
    expect(typeof fileId).toBe('string');

    const sameFileId = db.upsertFile(projectId, 'src/index.ts', 'hash2');
    expect(sameFileId).toBe(fileId);
  });

  it('creates and finishes analysis runs', () => {
    const projectId = db.createProject('/test', config);
    const runId = db.createAnalysisRun(projectId, config);
    expect(typeof runId).toBe('string');

    db.finishAnalysisRun(runId, 10, 5, 1000);
    const runs = db.getAnalysisRuns(projectId);
    expect(runs.length).toBe(1);
    expect(runs[0].total_files).toBe(10);
    expect(runs[0].dead_code_count).toBe(5);
    expect(runs[0].duration_ms).toBe(1000);
  });

  it('adds and retrieves suggestions', () => {
    const projectId = db.createProject('/test', config);
    const fileId = db.upsertFile(projectId, 'src/test.ts', 'hash');
    const runId = db.createAnalysisRun(projectId, config);

    db.addSuggestion({
      id: 'sug-1',
      analysisRunId: runId,
      fileId,
      symbolId: null,
      suggestionType: 'unused-export',
      reason: 'Test reason',
      diffPreview: 'diff',
      confidence: 0.95,
      isApplied: false,
    });

    const suggestions = db.getSuggestions(runId);
    expect(suggestions.length).toBe(1);
    expect(suggestions[0].reason).toBe('Test reason');
    expect(suggestions[0].suggestion_type).toBe('unused-export');
  });

  it('creates and manages patches', () => {
    const projectId = db.createProject('/test', config);
    const patchId = db.createPatch(projectId, 'sieve/cleanup-123');
    expect(typeof patchId).toBe('string');

    db.applyPatch(patchId, 'abc123');
    const patches = db.getPatches(projectId);
    expect(patches[0].status).toBe('applied');
    expect(patches[0].commit_hash).toBe('abc123');

    db.rollbackPatch(patchId);
    const rolledBack = db.getPatches(projectId);
    expect(rolledBack[0].status).toBe('rolled-back');
  });
});

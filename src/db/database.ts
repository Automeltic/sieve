import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import { SieveConfig, SourceFile, Symbol, Dependency, UsageRecord, DeadCodeSuggestion, Patch, AnalysisRun } from '../types';
import { generateId } from '../utils/helpers';
import { getLogger } from '../utils/logger';

export class DatabaseManager {
  private db: Database.Database;
  private config: SieveConfig;

  constructor(config: SieveConfig) {
    this.config = config;
    const dbDir = path.dirname(config.dbPath);
    if (!fs.existsSync(dbDir)) {
      fs.mkdirSync(dbDir, { recursive: true });
    }
    this.db = new Database(config.dbPath);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');
    this.initializeSchema();
  }

  private initializeSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY,
        root_path TEXT NOT NULL,
        config JSON,
        created_at TEXT DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS files (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id),
        relative_path TEXT NOT NULL,
        content_hash TEXT NOT NULL,
        last_analyzed_at TEXT,
        UNIQUE(project_id, relative_path)
      );

      CREATE TABLE IF NOT EXISTS symbols (
        id TEXT PRIMARY KEY,
        file_id TEXT NOT NULL REFERENCES files(id),
        name TEXT NOT NULL,
        kind TEXT NOT NULL CHECK(kind IN ('export','import','variable','function','class','interface','type')),
        line_number INTEGER,
        is_used_statically INTEGER DEFAULT 0,
        is_used_dynamically INTEGER DEFAULT 0,
        UNIQUE(file_id, name)
      );

      CREATE TABLE IF NOT EXISTS dependencies (
        id TEXT PRIMARY KEY,
        source_file_id TEXT NOT NULL REFERENCES files(id),
        target_file_id TEXT NOT NULL REFERENCES files(id),
        import_type TEXT NOT NULL CHECK(import_type IN ('static','dynamic','require')),
        UNIQUE(source_file_id, target_file_id)
      );

      CREATE TABLE IF NOT EXISTS usage_records (
        id TEXT PRIMARY KEY,
        symbol_id TEXT NOT NULL REFERENCES symbols(id),
        timestamp TEXT NOT NULL,
        call_stack TEXT,
        context TEXT
      );

      CREATE TABLE IF NOT EXISTS dead_code_suggestions (
        id TEXT PRIMARY KEY,
        analysis_run_id TEXT NOT NULL REFERENCES analysis_runs(id),
        file_id TEXT REFERENCES files(id),
        symbol_id TEXT REFERENCES symbols(id),
        suggestion_type TEXT NOT NULL CHECK(suggestion_type IN ('unused-export','unused-import','redundant-dep')),
        reason TEXT,
        diff_preview TEXT,
        confidence REAL DEFAULT 1.0,
        is_applied INTEGER DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS patches (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id),
        branch_name TEXT,
        commit_hash TEXT,
        status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','applied','rolled-back')),
        created_at TEXT DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS patch_suggestions (
        patch_id TEXT NOT NULL REFERENCES patches(id),
        suggestion_id TEXT NOT NULL REFERENCES dead_code_suggestions(id),
        PRIMARY KEY (patch_id, suggestion_id)
      );

      CREATE TABLE IF NOT EXISTS analysis_runs (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES projects(id),
        started_at TEXT,
        finished_at TEXT,
        total_files INTEGER,
        dead_code_count INTEGER,
        duration_ms INTEGER,
        config_snapshot JSON
      );

      CREATE TABLE IF NOT EXISTS plugins (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        version TEXT,
        enabled INTEGER DEFAULT 1,
        config JSON
      );
    `);
  }

  getProject(rootPath: string): { id: string } | null {
    const row = this.db.prepare('SELECT id FROM projects WHERE root_path = ?').get(rootPath) as { id: string } | undefined;
    return row || null;
  }

  createProject(rootPath: string, config: SieveConfig): string {
    const id = generateId();
    this.db.prepare('INSERT INTO projects (id, root_path, config) VALUES (?, ?, ?)').run(id, rootPath, JSON.stringify(config));
    return id;
  }

  upsertFile(projectId: string, relativePath: string, contentHash: string): string {
    const existing = this.db.prepare('SELECT id FROM files WHERE project_id = ? AND relative_path = ?').get(projectId, relativePath) as { id: string } | undefined;
    if (existing) {
      this.db.prepare('UPDATE files SET content_hash = ?, last_analyzed_at = datetime(\'now\') WHERE id = ?').run(contentHash, existing.id);
      return existing.id;
    }
    const id = generateId();
    this.db.prepare('INSERT INTO files (id, project_id, relative_path, content_hash, last_analyzed_at) VALUES (?, ?, ?, ?, datetime(\'now\'))').run(id, projectId, relativePath, contentHash);
    return id;
  }

  upsertSymbol(fileId: string, name: string, kind: string, lineNumber: number): string {
    const existing = this.db.prepare('SELECT id FROM symbols WHERE file_id = ? AND name = ?').get(fileId, name) as { id: string } | undefined;
    if (existing) return existing.id;
    const id = generateId();
    this.db.prepare('INSERT INTO symbols (id, file_id, name, kind, line_number) VALUES (?, ?, ?, ?, ?)').run(id, fileId, name, kind, lineNumber);
    return id;
  }

  upsertDependency(sourceFileId: string, targetFileId: string, importType: string): string {
    const existing = this.db.prepare('SELECT id FROM dependencies WHERE source_file_id = ? AND target_file_id = ?').get(sourceFileId, targetFileId) as { id: string } | undefined;
    if (existing) return existing.id;
    const id = generateId();
    this.db.prepare('INSERT INTO dependencies (id, source_file_id, target_file_id, import_type) VALUES (?, ?, ?, ?)').run(id, sourceFileId, targetFileId, importType);
    return id;
  }

  createAnalysisRun(projectId: string, config: SieveConfig): string {
    const id = generateId();
    this.db.prepare('INSERT INTO analysis_runs (id, project_id, started_at, config_snapshot) VALUES (?, ?, datetime(\'now\'), ?)').run(id, projectId, JSON.stringify(config));
    return id;
  }

  finishAnalysisRun(id: string, totalFiles: number, deadCodeCount: number, durationMs: number): void {
    this.db.prepare('UPDATE analysis_runs SET finished_at = datetime(\'now\'), total_files = ?, dead_code_count = ?, duration_ms = ? WHERE id = ?').run(totalFiles, deadCodeCount, durationMs, id);
  }

  addSuggestion(suggestion: DeadCodeSuggestion): void {
    this.db.prepare(
      'INSERT INTO dead_code_suggestions (id, analysis_run_id, file_id, symbol_id, suggestion_type, reason, diff_preview, confidence, is_applied) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ).run(suggestion.id, suggestion.analysisRunId, suggestion.fileId, suggestion.symbolId, suggestion.suggestionType, suggestion.reason, suggestion.diffPreview, suggestion.confidence, suggestion.isApplied ? 1 : 0);
  }

  getSuggestions(analysisRunId: string, type?: string): DeadCodeSuggestion[] {
    let query = 'SELECT * FROM dead_code_suggestions WHERE analysis_run_id = ?';
    const params: any[] = [analysisRunId];
    if (type) {
      query += ' AND suggestion_type = ?';
      params.push(type);
    }
    return this.db.prepare(query).all(...params) as DeadCodeSuggestion[];
  }

  createPatch(projectId: string, branchName: string): string {
    const id = generateId();
    this.db.prepare('INSERT INTO patches (id, project_id, branch_name, status) VALUES (?, ?, ?, ?)').run(id, projectId, branchName, 'pending');
    return id;
  }

  addPatchSuggestion(patchId: string, suggestionId: string): void {
    this.db.prepare('INSERT INTO patch_suggestions (patch_id, suggestion_id) VALUES (?, ?)').run(patchId, suggestionId);
  }

  applyPatch(id: string, commitHash: string): void {
    this.db.prepare('UPDATE patches SET status = ?, commit_hash = ? WHERE id = ?').run('applied', commitHash, id);
    const suggestions = this.db.prepare('SELECT suggestion_id FROM patch_suggestions WHERE patch_id = ?').all(id) as { suggestion_id: string }[];
    for (const s of suggestions) {
      this.db.prepare('UPDATE dead_code_suggestions SET is_applied = 1 WHERE id = ?').run(s.suggestion_id);
    }
  }

  rollbackPatch(id: string): void {
    this.db.prepare('UPDATE patches SET status = ? WHERE id = ?').run('rolled-back', id);
    const suggestions = this.db.prepare('SELECT suggestion_id FROM patch_suggestions WHERE patch_id = ?').all(id) as { suggestion_id: string }[];
    for (const s of suggestions) {
      this.db.prepare('UPDATE dead_code_suggestions SET is_applied = 0 WHERE id = ?').run(s.suggestion_id);
    }
  }

  getPatches(projectId: string): Patch[] {
    return this.db.prepare('SELECT * FROM patches WHERE project_id = ? ORDER BY created_at DESC').all(projectId) as Patch[];
  }

  getAnalysisRuns(projectId: string): AnalysisRun[] {
    return this.db.prepare('SELECT * FROM analysis_runs WHERE project_id = ? ORDER BY started_at DESC').all(projectId) as AnalysisRun[];
  }

  getFiles(projectId: string): SourceFile[] {
    return this.db.prepare('SELECT * FROM files WHERE project_id = ?').all(projectId) as SourceFile[];
  }

  getSymbols(fileId: string): Symbol[] {
    return this.db.prepare('SELECT * FROM symbols WHERE file_id = ?').all(fileId) as Symbol[];
  }

  getDependencies(sourceFileId: string): Dependency[] {
    return this.db.prepare('SELECT * FROM dependencies WHERE source_file_id = ?').all(sourceFileId) as Dependency[];
  }

  prepare(sql: string): Database.Statement {
    return this.db.prepare(sql);
  }

  close(): void {
    this.db.close();
  }
}

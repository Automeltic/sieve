import express from 'express';
import { Server } from 'http';
import { getLogger } from '../utils/logger';
import { SieveConfig, DeadCodeSuggestion, AnalysisRun } from '../types';
import { DatabaseManager } from '../db/database';
import { StaticAnalyzer } from '../analysis/static-analyzer';
import { PatchManager } from '../patch/patch-manager';
import { PluginManager } from '../plugin/plugin';
import path from 'path';

export class ApiServer {
  private app: express.Application;
  private server: Server | null = null;
  private config: SieveConfig;
  private db: DatabaseManager;
  private analyzer: StaticAnalyzer;
  private patchManager: PatchManager;
  private pluginManager: PluginManager;
  private lastRun: { run: AnalysisRun; suggestions: DeadCodeSuggestion[] } | null = null;

  constructor(
    config: SieveConfig,
    db: DatabaseManager,
    analyzer: StaticAnalyzer,
    patchManager: PatchManager,
    pluginManager: PluginManager,
  ) {
    this.config = config;
    this.db = db;
    this.analyzer = analyzer;
    this.patchManager = patchManager;
    this.pluginManager = pluginManager;
    this.app = express();
    this.setupRoutes();
  }

  private setupRoutes(): void {
    this.app.use(express.json());

    this.app.get('/api/health', (_req, res) => {
      res.json({ status: 'ok', timestamp: new Date().toISOString() });
    });

    this.app.post('/api/analyze', async (req, res) => {
      try {
        const projectPath = req.body.projectPath || process.cwd();
        const result = await this.analyzer.analyze(projectPath);
        this.lastRun = { run: result.run, suggestions: result.suggestions };
        res.json({
          runId: result.run.id,
          status: 'completed',
          totalFiles: result.run.totalFiles,
          deadCodeCount: result.run.deadCodeCount,
          durationMs: result.run.durationMs,
        });
      } catch (err: any) {
        res.status(500).json({ error: err.message });
      }
    });

    this.app.get('/api/analysis/:runId', (req, res) => {
      const runId = req.params.runId;
      const suggestions = this.db.getSuggestions(runId);
      res.json({ runId, suggestions, count: suggestions.length });
    });

    this.app.get('/api/suggestions', (req, res) => {
      const type = req.query.type as string | undefined;
      const runId = req.query.runId as string;
      if (!runId) {
        return res.status(400).json({ error: 'runId query parameter is required' });
      }
      const suggestions = this.db.getSuggestions(runId, type);
      res.json({ suggestions, total: suggestions.length });
    });

    this.app.get('/api/suggestions/:id/diff', (req, res) => {
      const suggestion = this.db.prepare('SELECT * FROM dead_code_suggestions WHERE id = ?').get(req.params.id) as DeadCodeSuggestion | undefined;
      if (!suggestion) return res.status(404).json({ error: 'Suggestion not found' });
      res.json({ id: suggestion.id, diff: suggestion.diffPreview });
    });

    this.app.post('/api/patches', async (req, res) => {
      try {
        const { suggestionIds, projectPath } = req.body;
        if (!suggestionIds || !Array.isArray(suggestionIds)) {
          return res.status(400).json({ error: 'suggestionIds array is required' });
        }
        const runId = req.body.runId || (this.lastRun?.run.id);
        const result = await this.patchManager.createPatch(
          projectPath || process.cwd(),
          suggestionIds,
          runId,
        );
        res.json({ patchId: result.patchId, branchName: result.branchName });
      } catch (err: any) {
        res.status(500).json({ error: err.message });
      }
    });

    this.app.post('/api/patches/:id/apply', async (req, res) => {
      try {
        const projectPath = req.body.projectPath || process.cwd();
        const commitHash = await this.patchManager.applyPatch(req.params.id, projectPath);
        res.json({ patchId: req.params.id, commitHash, status: 'applied' });
      } catch (err: any) {
        res.status(500).json({ error: err.message });
      }
    });

    this.app.post('/api/patches/:id/rollback', async (req, res) => {
      try {
        const projectPath = req.body.projectPath || process.cwd();
        await this.patchManager.rollbackPatch(req.params.id, projectPath);
        res.json({ patchId: req.params.id, status: 'rolled-back' });
      } catch (err: any) {
        res.status(500).json({ error: err.message });
      }
    });

    this.app.get('/api/patches', (req, res) => {
      const projectId = req.query.projectId as string;
      if (!projectId) return res.status(400).json({ error: 'projectId query parameter is required' });
      const patches = this.db.getPatches(projectId);
      res.json({ patches });
    });

    this.app.get('/api/projects', (req, res) => {
      const projects = this.db.prepare('SELECT * FROM projects').all();
      res.json({ projects });
    });

    this.app.get('/api/analysis-runs', (req, res) => {
      const projectId = req.query.projectId as string;
      if (!projectId) return res.status(400).json({ error: 'projectId query parameter is required' });
      const runs = this.db.getAnalysisRuns(projectId);
      res.json({ runs });
    });

    this.app.post('/api/plugins', (req, res) => {
      const { name, version, config } = req.body;
      if (!name) return res.status(400).json({ error: 'name is required' });
      const id = require('../utils/helpers').generateId();
      this.db.prepare('INSERT INTO plugins (id, name, version, config) VALUES (?, ?, ?, ?)').run(id, name, version || '1.0.0', config ? JSON.stringify(config) : null);
      res.json({ pluginId: id, name, status: 'registered' });
    });

    this.app.use(express.static(path.resolve(__dirname, '../../ui/dist')));
    this.app.get('*', (_req, res) => {
      res.sendFile(path.resolve(__dirname, '../../ui/dist/index.html'));
    });
  }

  async start(): Promise<void> {
    return new Promise((resolve) => {
      this.server = this.app.listen(this.config.uiPort, () => {
        getLogger().info(`Sieve API server running on http://localhost:${this.config.uiPort}`);
        resolve();
      });
    });
  }

  async stop(): Promise<void> {
    return new Promise((resolve) => {
      if (this.server) {
        this.server.close(() => resolve());
      } else {
        resolve();
      }
    });
  }
}

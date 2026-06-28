import { Command } from 'commander';
import { loadConfig, initConfig } from '../utils/config';
import { initLogger, getLogger } from '../utils/logger';
import { DatabaseManager } from '../db/database';
import { StaticAnalyzer } from '../analysis/static-analyzer';
import { DynamicInstrumenter } from '../analysis/dynamic-instrumenter';
import { PluginManager } from '../plugin/plugin';
import { PatchManager } from '../patch/patch-manager';
import { ReportGenerator } from '../report/report-generator';
import { ApiServer } from '../api/server';
import { SieveConfig } from '../types';
import path from 'path';
import fs from 'fs';

export async function main(): Promise<void> {
  const program = new Command();

  program
    .name('sieve')
    .description('A modern dead code analysis and pruning tool for JavaScript/TypeScript projects')
    .version('1.0.0');

  program
    .command('init')
    .description('Initialize sieve.config.json in the current directory')
    .argument('[path]', 'Project path')
    .action((projectPath?: string) => {
      initConfig(projectPath);
    });

  program
    .command('analyze')
    .description('Run dead code analysis on a project')
    .option('-p, --path <path>', 'Project path', process.cwd())
    .option('-c, --config <path>', 'Config file path')
    .option('-o, --output <format>', 'Output format: text, json, html', 'text')
    .option('--dynamic', 'Enable dynamic analysis')
    .option('--json', 'Output as JSON')
    .action(async (options) => {
      const config = loadConfig(options.config);
      if (options.output) config.output = options.output as SieveConfig['output'];
      if (options.dynamic) config.dynamicAnalysis = true;
      if (options.json) config.output = 'json';

      initLogger(config);
      const log = getLogger();

      const projectPath = path.resolve(options.path);
      if (!fs.existsSync(projectPath)) {
        log.error(`Project path does not exist: ${projectPath}`);
        process.exit(1);
      }

      log.info(`Analyzing project: ${projectPath}`);

      const db = new DatabaseManager(config);
      const pluginManager = new PluginManager(config);
      pluginManager.loadPlugins();

      const analyzer = new StaticAnalyzer(config, db, pluginManager);
      const instrumenter = new DynamicInstrumenter(config, db);

      instrumenter.install();

      const result = await analyzer.analyze(projectPath);

      if (config.dynamicAnalysis) {
        await instrumenter.runWithTracking();
      }

      instrumenter.uninstall();

      const reportGen = new ReportGenerator();

      if (config.output === 'json') {
        console.log(reportGen.generateJsonReport(
          result.run, result.suggestions, result.files, result.symbols, result.dependencies,
        ));
      } else if (config.output === 'html') {
        const html = reportGen.generateHtmlReport(
          result.run, result.suggestions, result.files, result.symbols, result.dependencies, projectPath,
        );
        const reportPath = path.resolve(process.cwd(), 'sieve-report.html');
        fs.writeFileSync(reportPath, html);
        log.info(`HTML report written to ${reportPath}`);
      } else {
        console.log(reportGen.generateTextReport(
          result.run, result.suggestions, result.files, result.symbols, result.dependencies, projectPath,
        ));
      }

      db.close();
    });

  program
    .command('patch')
    .description('Manage dead code patches')
    .option('-p, --path <path>', 'Project path', process.cwd())
    .option('-c, --config <path>', 'Config file path')
    .addCommand(
      new Command('create')
        .description('Create a patch from suggestions')
        .option('--suggestions <ids>', 'Comma-separated suggestion IDs')
        .option('--run <runId>', 'Analysis run ID')
        .option('--all', 'Include all suggestions from the latest run')
        .action(async (options, cmd) => {
          const config = loadConfig(cmd.parent?.config);
          initLogger(config);
          const log = getLogger();
          const projectPath = path.resolve(cmd.parent?.path || process.cwd());
          const db = new DatabaseManager(config);
          const patchManager = new PatchManager(config, db);

          let suggestionIds: string[] = [];
          if (options.all) {
            const projectId = db.getProject(projectPath)?.id;
            if (!projectId) {
              log.error('No analysis found. Run sieve analyze first.');
              process.exit(1);
            }
            const runs = db.getAnalysisRuns(projectId);
            if (runs.length === 0) {
              log.error('No analysis runs found.');
              process.exit(1);
            }
            const suggestions = db.getSuggestions(runs[0].id);
            suggestionIds = suggestions.map(s => s.id);
          } else if (options.suggestions) {
            suggestionIds = options.suggestions.split(',').map((s: string) => s.trim());
          } else {
            log.error('Please provide --suggestions or --all');
            process.exit(1);
          }

          const runId = options.run || (db.getAnalysisRuns(db.getProject(projectPath)?.id || '')?.[0]?.id);
          const result = await patchManager.createPatch(projectPath, suggestionIds, runId);
          log.info(`Patch created: ${result.patchId} on branch ${result.branchName}`);
          db.close();
        }),
    )
    .addCommand(
      new Command('apply')
        .description('Apply a patch')
        .argument('<patchId>', 'Patch ID')
        .action(async (patchId, options, cmd) => {
          const config = loadConfig(cmd.parent?.config);
          initLogger(config);
          const log = getLogger();
          const projectPath = path.resolve(cmd.parent?.path || process.cwd());
          const db = new DatabaseManager(config);
          const patchManager = new PatchManager(config, db);
          const commitHash = await patchManager.applyPatch(patchId, projectPath);
          log.info(`Patch ${patchId} applied. Commit: ${commitHash}`);
          db.close();
        }),
    )
    .addCommand(
      new Command('rollback')
        .description('Rollback a patch')
        .argument('<patchId>', 'Patch ID')
        .action(async (patchId, options, cmd) => {
          const config = loadConfig(cmd.parent?.config);
          initLogger(config);
          const log = getLogger();
          const projectPath = path.resolve(cmd.parent?.path || process.cwd());
          const db = new DatabaseManager(config);
          const patchManager = new PatchManager(config, db);
          await patchManager.rollbackPatch(patchId, projectPath);
          log.info(`Patch ${patchId} rolled back`);
          db.close();
        }),
    )
    .addCommand(
      new Command('dry-run')
        .description('Preview a patch without applying')
        .argument('<patchId>', 'Patch ID')
        .action(async (patchId, options, cmd) => {
          const config = loadConfig(cmd.parent?.config);
          initLogger(config);
          const projectPath = path.resolve(cmd.parent?.path || process.cwd());
          const db = new DatabaseManager(config);
          const patchManager = new PatchManager(config, db);
          const diff = await patchManager.dryRun(patchId, projectPath);
          console.log(diff);
          db.close();
        }),
    );

  program
    .command('ui')
    .description('Start the interactive report UI')
    .option('-p, --path <path>', 'Project path', process.cwd())
    .option('-c, --config <path>', 'Config file path')
    .option('--port <port>', 'UI server port', '3000')
    .action(async (options) => {
      const config = loadConfig(options.config);
      config.uiPort = parseInt(options.port, 10);
      initLogger(config);
      const log = getLogger();

      const projectPath = path.resolve(options.path);
      const db = new DatabaseManager(config);
      const pluginManager = new PluginManager(config);
      pluginManager.loadPlugins();
      const analyzer = new StaticAnalyzer(config, db, pluginManager);
      const patchManager = new PatchManager(config, db);
      const apiServer = new ApiServer(config, db, analyzer, patchManager, pluginManager);

      await apiServer.start();
      log.info(`Sieve UI available at http://localhost:${config.uiPort}`);

      process.on('SIGINT', async () => {
        await apiServer.stop();
        db.close();
        process.exit(0);
      });
    });

  program.parse(process.argv);
}

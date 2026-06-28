import fs from 'fs';
import path from 'path';
import { glob } from 'glob';
const { parse } = require('@typescript-eslint/parser');
import { hashContent, generateId } from '../utils/helpers';
import { getLogger } from '../utils/logger';
import { SieveConfig, SourceFile, Symbol, Dependency, DeadCodeSuggestion, AnalysisRun, RuleResult } from '../types';
import { DatabaseManager } from '../db/database';
import { PluginManager } from '../plugin/plugin';

export class StaticAnalyzer {
  private config: SieveConfig;
  private db: DatabaseManager;
  private pluginManager: PluginManager;

  constructor(config: SieveConfig, db: DatabaseManager, pluginManager: PluginManager) {
    this.config = config;
    this.db = db;
    this.pluginManager = pluginManager;
  }

  async analyze(projectPath: string): Promise<{
    run: AnalysisRun;
    suggestions: DeadCodeSuggestion[];
    files: SourceFile[];
    symbols: Symbol[];
    dependencies: Dependency[];
  }> {
    const log = getLogger();
    const startTime = Date.now();

    let projectId = this.db.getProject(projectPath)?.id;
    if (!projectId) {
      projectId = this.db.createProject(projectPath, this.config);
    }

    const runId = this.db.createAnalysisRun(projectId, this.config);
    log.info(`Analysis run started: ${runId}`);

    const filePaths = await this.discoverFiles(projectPath);
    log.info(`Discovered ${filePaths.length} files`);

    const files: SourceFile[] = [];
    const allSymbols: Symbol[] = [];
    const allDependencies: Dependency[] = [];
    const allSuggestions: DeadCodeSuggestion[] = [];

    const fileIdMap = new Map<string, string>();
    const fileContentMap = new Map<string, string>();
    const fileAstMap = new Map<string, any>();

    for (const filePath of filePaths) {
      const content = fs.readFileSync(filePath, 'utf-8');
      const relativePath = path.relative(projectPath, filePath);
      const contentHash = hashContent(content);
      const fileId = this.db.upsertFile(projectId, relativePath, contentHash);
      fileIdMap.set(filePath, fileId);
      fileContentMap.set(filePath, content);
      files.push({
        id: fileId,
        projectId,
        relativePath,
        contentHash,
        lastAnalyzedAt: new Date().toISOString(),
      });

      try {
        const ast = parse(content, {
          sourceType: 'module',
          ecmaFeatures: { jsx: true },
          range: true,
          loc: true,
        });
        fileAstMap.set(filePath, ast);
      } catch (err: any) {
        log.warn(`Failed to parse ${filePath}: ${err.message}`);
      }
    }

    for (const filePath of filePaths) {
      const fileId = fileIdMap.get(filePath)!;
      const content = fileContentMap.get(filePath)!;
      const ast = fileAstMap.get(filePath);
      if (!ast) continue;

      const symbols = this.extractSymbols(ast, fileId, content);
      for (const sym of symbols) {
        this.db.upsertSymbol(fileId, sym.name, sym.kind, sym.lineNumber);
        allSymbols.push(sym);
      }

      const deps = this.extractDependencies(ast, fileId, fileIdMap, filePath, projectPath);
      for (const dep of deps) {
        this.db.upsertDependency(dep.sourceFileId, dep.targetFileId, dep.importType);
        allDependencies.push(dep);
      }

      const suggestions = this.detectDeadCode(ast, fileId, runId, content, symbols, filePath, projectPath);
      for (const sug of suggestions) {
        this.db.addSuggestion(sug);
        allSuggestions.push(sug);
      }

      const pluginResults = this.pluginManager.runRules(ast, filePath, content, symbols);
      for (const pr of pluginResults) {
        const sug: DeadCodeSuggestion = {
          id: generateId(),
          analysisRunId: runId,
          fileId,
          symbolId: null,
          suggestionType: pr.type === 'custom' ? 'unused-export' : pr.type,
          reason: pr.reason,
          diffPreview: pr.diffPreview || '',
          confidence: pr.confidence,
          isApplied: false,
        };
        this.db.addSuggestion(sug);
        allSuggestions.push(sug);
      }
    }

    const redundantDeps = this.detectRedundantDependencies(projectPath, projectId, runId);
    allSuggestions.push(...redundantDeps);

    const durationMs = Date.now() - startTime;
    this.db.finishAnalysisRun(runId, files.length, allSuggestions.length, durationMs);

    const run: AnalysisRun = {
      id: runId,
      projectId,
      startedAt: new Date(startTime).toISOString(),
      finishedAt: new Date().toISOString(),
      totalFiles: files.length,
      deadCodeCount: allSuggestions.length,
      durationMs,
      configSnapshot: JSON.stringify(this.config),
    };

    log.info(`Analysis complete: ${allSuggestions.length} dead code suggestions found in ${durationMs}ms`);

    return { run, suggestions: allSuggestions, files, symbols: allSymbols, dependencies: allDependencies };
  }

  private async discoverFiles(projectPath: string): Promise<string[]> {
    const patterns = this.config.include.length > 0 ? this.config.include : ['**/*.{js,jsx,ts,tsx}'];
    const excludePatterns = this.config.exclude.length > 0
      ? this.config.exclude
      : ['node_modules', 'dist', '.git', 'build', 'coverage'];

    const files: string[] = [];
    for (const pattern of patterns) {
      const matches = await glob(pattern, {
        cwd: projectPath,
        ignore: excludePatterns,
        nodir: true,
        absolute: true,
      });
      files.push(...matches);
    }
    return [...new Set(files)];
  }

  private extractSymbols(ast: any, fileId: string, content: string): Symbol[] {
    const symbols: Symbol[] = [];
    const lines = content.split('\n');

    const visitNode = (node: any, parent?: any) => {
      if (!node || typeof node !== 'object') return;

      if (node.type === 'ExportNamedDeclaration' && node.declaration) {
        if (node.declaration.type === 'VariableDeclaration') {
          for (const decl of node.declaration.declarations) {
            if (decl.id?.type === 'Identifier') {
              symbols.push({
                id: generateId(),
                fileId,
                name: decl.id.name,
                kind: 'export',
                lineNumber: decl.id.loc?.start?.line || 0,
                isUsedStatically: false,
                isUsedDynamically: false,
              });
            }
          }
        } else if (node.declaration.type === 'FunctionDeclaration' && node.declaration.id) {
          symbols.push({
            id: generateId(),
            fileId,
            name: node.declaration.id.name,
            kind: 'export',
            lineNumber: node.declaration.id.loc?.start?.line || 0,
            isUsedStatically: false,
            isUsedDynamically: false,
          });
        } else if (node.declaration.type === 'ClassDeclaration' && node.declaration.id) {
          symbols.push({
            id: generateId(),
            fileId,
            name: node.declaration.id.name,
            kind: 'export',
            lineNumber: node.declaration.id.loc?.start?.line || 0,
            isUsedStatically: false,
            isUsedDynamically: false,
          });
        } else if (node.declaration.type === 'TSTypeAliasDeclaration' && node.declaration.id) {
          symbols.push({
            id: generateId(),
            fileId,
            name: node.declaration.id.name,
            kind: 'type',
            lineNumber: node.declaration.id.loc?.start?.line || 0,
            isUsedStatically: false,
            isUsedDynamically: false,
          });
        } else if (node.declaration.type === 'TSInterfaceDeclaration' && node.declaration.id) {
          symbols.push({
            id: generateId(),
            fileId,
            name: node.declaration.id.name,
            kind: 'interface',
            lineNumber: node.declaration.id.loc?.start?.line || 0,
            isUsedStatically: false,
            isUsedDynamically: false,
          });
        }
      }

      if (node.type === 'ExportDefaultDeclaration' && node.declaration) {
        const name = node.declaration.id?.name || 'default';
        symbols.push({
          id: generateId(),
          fileId,
          name,
          kind: 'export',
          lineNumber: node.declaration.loc?.start?.line || 0,
          isUsedStatically: false,
          isUsedDynamically: false,
        });
      }

      if (node.type === 'ImportDeclaration') {
        for (const spec of node.specifiers || []) {
          const name = spec.local?.name;
          if (name) {
            symbols.push({
              id: generateId(),
              fileId,
              name,
              kind: 'import',
              lineNumber: spec.loc?.start?.line || 0,
              isUsedStatically: false,
              isUsedDynamically: false,
            });
          }
        }
      }

      if (node.type === 'VariableDeclaration' && parent?.type !== 'ExportNamedDeclaration') {
        for (const decl of node.declarations) {
          if (decl.id?.type === 'Identifier') {
            symbols.push({
              id: generateId(),
              fileId,
              name: decl.id.name,
              kind: 'variable',
              lineNumber: decl.id.loc?.start?.line || 0,
              isUsedStatically: false,
              isUsedDynamically: false,
            });
          }
        }
      }

      if (node.type === 'FunctionDeclaration' && parent?.type !== 'ExportNamedDeclaration' && node.id) {
        symbols.push({
          id: generateId(),
          fileId,
          name: node.id.name,
          kind: 'function',
          lineNumber: node.id.loc?.start?.line || 0,
          isUsedStatically: false,
          isUsedDynamically: false,
        });
      }

      if (node.type === 'ClassDeclaration' && parent?.type !== 'ExportNamedDeclaration' && node.id) {
        symbols.push({
          id: generateId(),
          fileId,
          name: node.id.name,
          kind: 'class',
          lineNumber: node.id.loc?.start?.line || 0,
          isUsedStatically: false,
          isUsedDynamically: false,
        });
      }

      for (const key of Object.keys(node)) {
        if (key === 'parent') continue;
        const child = node[key];
        if (Array.isArray(child)) {
          for (const c of child) {
            if (c && typeof c.type === 'string') {
              visitNode(c, node);
            }
          }
        } else if (child && typeof child.type === 'string') {
          visitNode(child, node);
        }
      }
    };

    visitNode(ast);
    return symbols;
  }

  private extractDependencies(
    ast: any,
    sourceFileId: string,
    fileIdMap: Map<string, string>,
    sourcePath: string,
    projectPath: string,
  ): Dependency[] {
    const deps: Dependency[] = [];

    const visitNode = (node: any) => {
      if (!node || typeof node !== 'object') return;

      if (node.type === 'ImportDeclaration' && node.source?.value) {
        const importPath = this.resolveImportPath(sourcePath, node.source.value, projectPath);
        if (importPath && fileIdMap.has(importPath)) {
          deps.push({
            id: generateId(),
            sourceFileId,
            targetFileId: fileIdMap.get(importPath)!,
            importType: 'static',
          });
        }
      }

      if (node.type === 'CallExpression' && node.callee?.name === 'require' && node.arguments[0]?.value) {
        const importPath = this.resolveImportPath(sourcePath, node.arguments[0].value, projectPath);
        if (importPath && fileIdMap.has(importPath)) {
          deps.push({
            id: generateId(),
            sourceFileId,
            targetFileId: fileIdMap.get(importPath)!,
            importType: 'require',
          });
        }
      }

      if (node.type === 'CallExpression' && node.callee?.type === 'Import' && node.arguments[0]?.value) {
        const importPath = this.resolveImportPath(sourcePath, node.arguments[0].value, projectPath);
        if (importPath && fileIdMap.has(importPath)) {
          deps.push({
            id: generateId(),
            sourceFileId,
            targetFileId: fileIdMap.get(importPath)!,
            importType: 'dynamic',
          });
        }
      }

      if (node.type === 'ExportAllDeclaration' && node.source?.value) {
        const importPath = this.resolveImportPath(sourcePath, node.source.value, projectPath);
        if (importPath && fileIdMap.has(importPath)) {
          deps.push({
            id: generateId(),
            sourceFileId,
            targetFileId: fileIdMap.get(importPath)!,
            importType: 'static',
          });
        }
      }

      if (node.type === 'ExportNamedDeclaration' && node.source?.value) {
        const importPath = this.resolveImportPath(sourcePath, node.source.value, projectPath);
        if (importPath && fileIdMap.has(importPath)) {
          deps.push({
            id: generateId(),
            sourceFileId,
            targetFileId: fileIdMap.get(importPath)!,
            importType: 'static',
          });
        }
      }

      for (const key of Object.keys(node)) {
        if (key === 'parent') continue;
        const child = node[key];
        if (Array.isArray(child)) {
          for (const c of child) {
            if (c && typeof c.type === 'string') visitNode(c);
          }
        } else if (child && typeof child.type === 'string') {
          visitNode(child);
        }
      }
    };

    visitNode(ast);
    return deps;
  }

  private resolveImportPath(sourcePath: string, importSpec: string, projectPath: string): string | null {
    if (!importSpec.startsWith('.') && !importSpec.startsWith('/')) return null;

    const sourceDir = path.dirname(sourcePath);
    const extensions = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '/index.ts', '/index.tsx', '/index.js', '/index.jsx'];

    const base = path.resolve(sourceDir, importSpec);
    for (const ext of extensions) {
      const fullPath = base + ext;
      if (fs.existsSync(fullPath)) return fullPath;
      const dirIndex = path.join(base, 'index' + ext);
      if (fs.existsSync(dirIndex)) return dirIndex;
    }

    if (fs.existsSync(base) && fs.statSync(base).isDirectory()) {
      for (const ext of extensions) {
        const indexPath = path.join(base, 'index' + ext);
        if (fs.existsSync(indexPath)) return indexPath;
      }
    }

    return null;
  }

  private detectDeadCode(
    ast: any,
    fileId: string,
    runId: string,
    content: string,
    symbols: Symbol[],
    filePath: string,
    projectPath: string,
  ): DeadCodeSuggestion[] {
    const suggestions: DeadCodeSuggestion[] = [];
    const usedNames = new Set<string>();
    const importNames = new Set<string>();
    const declaredNames = new Set<string>();

    const visitNode = (node: any, parent?: any) => {
      if (!node || typeof node !== 'object') return;

      if (node.type === 'ImportDeclaration') {
        for (const spec of node.specifiers || []) {
          if (spec.local?.name) {
            importNames.add(spec.local.name);
            declaredNames.add(spec.local.name);
          }
        }
        return;
      }

      if (node.type === 'ExportNamedDeclaration') {
        if (node.declaration) {
          if (node.declaration.type === 'VariableDeclaration') {
            for (const decl of node.declaration.declarations) {
              if (decl.id?.type === 'Identifier') {
                declaredNames.add(decl.id.name);
              }
            }
          } else if (node.declaration.id?.name) {
            declaredNames.add(node.declaration.id.name);
          }
        }
        if (node.source) return;
        return;
      }

      if (node.type === 'ExportDefaultDeclaration') {
        if (node.declaration?.id?.name) {
          declaredNames.add(node.declaration.id.name);
        }
        return;
      }

      if (node.type === 'VariableDeclaration') {
        for (const decl of node.declarations) {
          if (decl.id?.type === 'Identifier') {
            declaredNames.add(decl.id.name);
          }
        }
      }

      if (node.type === 'FunctionDeclaration' && node.id?.name) {
        declaredNames.add(node.id.name);
      }

      if (node.type === 'ClassDeclaration' && node.id?.name) {
        declaredNames.add(node.id.name);
      }

      if (node.type === 'Identifier' && node.name && !declaredNames.has(node.name)) {
        usedNames.add(node.name);
      }

      for (const key of Object.keys(node)) {
        if (key === 'parent') continue;
        const child = node[key];
        if (Array.isArray(child)) {
          for (const c of child) {
            if (c && typeof c.type === 'string') visitNode(c, node);
          }
        } else if (child && typeof child.type === 'string') {
          visitNode(child, node);
        }
      }
    };

    visitNode(ast);

    for (const sym of symbols) {
      if (sym.kind === 'import' && !usedNames.has(sym.name)) {
        const relativePath = path.relative(projectPath, filePath);
        const diffPreview = this.generateRemoveLineDiff(content, sym.lineNumber);
        suggestions.push({
          id: generateId(),
          analysisRunId: runId,
          fileId,
          symbolId: sym.id,
          suggestionType: 'unused-import',
          reason: `Import "${sym.name}" is never used in this file`,
          diffPreview,
          confidence: 0.95,
          isApplied: false,
        });
      }

      if (sym.kind === 'export' && !usedNames.has(sym.name) && sym.name !== 'default') {
        const relativePath = path.relative(projectPath, filePath);
        const diffPreview = this.generateRemoveLineDiff(content, sym.lineNumber);
        suggestions.push({
          id: generateId(),
          analysisRunId: runId,
          fileId,
          symbolId: sym.id,
          suggestionType: 'unused-export',
          reason: `Export "${sym.name}" is never referenced anywhere in the project`,
          diffPreview,
          confidence: 0.9,
          isApplied: false,
        });
      }

      if ((sym.kind === 'variable' || sym.kind === 'function' || sym.kind === 'class') && !usedNames.has(sym.name)) {
        const relativePath = path.relative(projectPath, filePath);
        const diffPreview = this.generateRemoveLineDiff(content, sym.lineNumber);
        suggestions.push({
          id: generateId(),
          analysisRunId: runId,
          fileId,
          symbolId: sym.id,
          suggestionType: 'unused-export',
          reason: `"${sym.name}" is declared but never used`,
          diffPreview,
          confidence: 0.85,
          isApplied: false,
        });
      }
    }

    return suggestions;
  }

  private generateRemoveLineDiff(content: string, lineNumber: number): string {
    const lines = content.split('\n');
    if (lineNumber < 1 || lineNumber > lines.length) return '';
    const line = lines[lineNumber - 1];
    const newLines = [...lines];
    newLines[lineNumber - 1] = '';
    const newContent = newLines.filter(l => l !== '').join('\n');
    return `--- a/file\n+++ b/file\n@@ -${lineNumber},1 +${lineNumber},0 @@\n-${line}`;
  }

  private detectRedundantDependencies(
    projectPath: string,
    projectId: string,
    runId: string,
  ): DeadCodeSuggestion[] {
    const suggestions: DeadCodeSuggestion[] = [];
    const packageJsonPath = path.resolve(projectPath, 'package.json');

    if (!fs.existsSync(packageJsonPath)) return suggestions;

    try {
      const pkg = JSON.parse(fs.readFileSync(packageJsonPath, 'utf-8'));
      const allDeps = { ...pkg.dependencies, ...pkg.devDependencies };

      const allFiles: string[] = [];
      const walkDir = (dir: string) => {
        try {
          const entries = fs.readdirSync(dir, { withFileTypes: true });
          for (const entry of entries) {
            const fullPath = path.join(dir, entry.name);
            if (entry.isDirectory() && !entry.name.startsWith('.') && entry.name !== 'node_modules') {
              walkDir(fullPath);
            } else if (entry.isFile() && /\.(js|jsx|ts|tsx|mjs|cjs)$/.test(entry.name)) {
              allFiles.push(fullPath);
            }
          }
        } catch { /* skip */ }
      };
      walkDir(projectPath);

      const allContent = allFiles.map(f => fs.readFileSync(f, 'utf-8')).join('\n');

      for (const [depName] of Object.entries(allDeps)) {
        const importPatterns = [
          `require('${depName}')`,
          `require("${depName}")`,
          `from '${depName}'`,
          `from "${depName}"`,
          `import('${depName}')`,
          `import("${depName}")`,
        ];

        const isUsed = importPatterns.some(p => allContent.includes(p));

        if (!isUsed) {
          suggestions.push({
            id: generateId(),
            analysisRunId: runId,
            fileId: '',
            symbolId: null,
            suggestionType: 'redundant-dep',
            reason: `Dependency "${depName}" is listed in package.json but never imported anywhere in the project`,
            diffPreview: `Remove "${depName}" from package.json dependencies`,
            confidence: 0.8,
            isApplied: false,
          });
        }
      }
    } catch (err: any) {
      getLogger().warn(`Failed to check redundant deps: ${err.message}`);
    }

    return suggestions;
  }
}

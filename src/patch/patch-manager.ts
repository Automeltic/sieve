import simpleGit from 'simple-git';
import path from 'path';
import fs from 'fs';
import { getLogger } from '../utils/logger';
import { SieveConfig, Patch, DeadCodeSuggestion } from '../types';
import { DatabaseManager } from '../db/database';
import { generateId } from '../utils/helpers';

export class PatchManager {
  private config: SieveConfig;
  private db: DatabaseManager;
  private git;

  constructor(config: SieveConfig, db: DatabaseManager) {
    this.config = config;
    this.db = db;
    this.git = simpleGit(process.cwd());
  }

  async createPatch(
    projectPath: string,
    suggestionIds: string[],
    runId: string,
  ): Promise<{ patchId: string; branchName: string }> {
    const log = getLogger();
    const projectId = this.db.getProject(projectPath)?.id;
    if (!projectId) throw new Error('Project not found. Run analysis first.');

    const branchName = `sieve/cleanup-${Date.now()}`;
    const patchId = this.db.createPatch(projectId, branchName);

    for (const sid of suggestionIds) {
      this.db.addPatchSuggestion(patchId, sid);
    }

    log.info(`Created patch ${patchId} on branch ${branchName}`);

    return { patchId, branchName };
  }

  async applyPatch(patchId: string, projectPath: string): Promise<string> {
    const log = getLogger();
    const db = this.db;

    const patch = db.prepare('SELECT * FROM patches WHERE id = ?').get(patchId) as Patch | undefined;
    if (!patch) throw new Error(`Patch ${patchId} not found`);
    if (patch.status !== 'pending') throw new Error(`Patch ${patchId} is already ${patch.status}`);

    const suggestions = db.prepare(`
      SELECT dcs.*, f.relative_path
      FROM dead_code_suggestions dcs
      JOIN patch_suggestions ps ON dcs.id = ps.suggestion_id
      JOIN files f ON dcs.file_id = f.id
      WHERE ps.patch_id = ?
    `).all(patchId) as (DeadCodeSuggestion & { relative_path: string })[];

    const isGitRepo = fs.existsSync(path.join(projectPath, '.git'));

    if (isGitRepo) {
      const git = simpleGit(projectPath);
      const currentBranch = (await git.branch()).current;
      await git.checkoutLocalBranch(patch.branchName);
      log.info(`Created git branch: ${patch.branchName}`);
    }

    const modifiedFiles = new Set<string>();

    for (const suggestion of suggestions) {
      const filePath = path.join(projectPath, suggestion.relative_path);
      if (!fs.existsSync(filePath)) {
        log.warn(`File not found: ${filePath}`);
        continue;
      }

      let content = fs.readFileSync(filePath, 'utf-8');
      const lines = content.split('\n');

      if (suggestion.suggestionType === 'unused-import') {
        const importLines: number[] = [];
        const ast = this.parseContent(content);
        if (ast) {
          this.findImportLines(ast, lines, importLines);
        }
        const linesToRemove = new Set(importLines);
        const newLines = lines.filter((_, i) => !linesToRemove.has(i));
        fs.writeFileSync(filePath, newLines.join('\n'));
        modifiedFiles.add(filePath);
      } else if (suggestion.suggestionType === 'unused-export') {
        const exportLines: number[] = [];
        const ast = this.parseContent(content);
        if (ast) {
          this.findExportLines(ast, lines, exportLines);
        }
        const linesToRemove = new Set(exportLines);
        const newLines = lines.filter((_, i) => !linesToRemove.has(i));
        fs.writeFileSync(filePath, newLines.join('\n'));
        modifiedFiles.add(filePath);
      }
    }

    let commitHash = '';

    if (isGitRepo && modifiedFiles.size > 0) {
      const git = simpleGit(projectPath);
      await git.add(Array.from(modifiedFiles));
      const commitResult = await git.commit(`sieve: apply dead code cleanup patch ${patchId}`);
      commitHash = commitResult.commit || '';
      log.info(`Committed changes: ${commitHash}`);
    }

    this.db.applyPatch(patchId, commitHash);
    log.info(`Patch ${patchId} applied successfully`);

    return commitHash;
  }

  async rollbackPatch(patchId: string, projectPath: string): Promise<void> {
    const log = getLogger();
    const patch = this.db.prepare('SELECT * FROM patches WHERE id = ?').get(patchId) as Patch | undefined;
    if (!patch) throw new Error(`Patch ${patchId} not found`);
    if (patch.status !== 'applied') throw new Error(`Patch ${patchId} is not applied`);

    const isGitRepo = fs.existsSync(path.join(projectPath, '.git'));

    if (isGitRepo && patch.commitHash) {
      const git = simpleGit(projectPath);
      await git.revert(patch.commitHash);
      log.info(`Reverted commit: ${patch.commitHash}`);
    }

    this.db.rollbackPatch(patchId);
    log.info(`Patch ${patchId} rolled back`);
  }

  async dryRun(patchId: string, projectPath: string): Promise<string> {
    const suggestions = this.db.prepare(`
      SELECT dcs.*, f.relative_path
      FROM dead_code_suggestions dcs
      JOIN patch_suggestions ps ON dcs.id = ps.suggestion_id
      JOIN files f ON dcs.file_id = f.id
      WHERE ps.patch_id = ?
    `).all(patchId) as (DeadCodeSuggestion & { relative_path: string })[];

    let diff = '';
    for (const suggestion of suggestions) {
      const filePath = path.join(projectPath, suggestion.relative_path);
      if (fs.existsSync(filePath)) {
        const content = fs.readFileSync(filePath, 'utf-8');
        const lines = content.split('\n');
      if (suggestion.suggestionType === 'unused-import') {
          const importLines: number[] = [];
          const ast = this.parseContent(content);
          if (ast) this.findImportLines(ast, lines, importLines);
          const newLines = lines.filter((_, i) => !importLines.includes(i));
          diff += `--- a/${suggestion.relative_path}\n+++ b/${suggestion.relative_path}\n`;
          for (let i = 0; i < lines.length; i++) {
            if (importLines.includes(i)) {
              diff += `-${lines[i]}\n`;
            }
          }
          diff += '\n';
        }
      }
    }

    return diff;
  }

  private parseContent(content: string): any {
    try {
      const { parse } = require('@typescript-eslint/parser');
      return parse(content, {
        sourceType: 'module',
        ecmaFeatures: { jsx: true },
        range: true,
        loc: true,
      });
    } catch {
      return null;
    }
  }

  private findImportLines(ast: any, lines: string[], result: number[]): void {
    const visit = (node: any) => {
      if (!node || typeof node !== 'object') return;
      if (node.type === 'ImportDeclaration' && node.loc) {
        for (let i = node.loc.start.line - 1; i <= node.loc.end.line - 1; i++) {
          result.push(i);
        }
      }
      for (const key of Object.keys(node)) {
        if (key === 'parent') continue;
        const child = node[key];
        if (Array.isArray(child)) {
          for (const c of child) {
            if (c && typeof c.type === 'string') visit(c);
          }
        } else if (child && typeof child.type === 'string') {
          visit(child);
        }
      }
    };
    visit(ast);
  }

  private findExportLines(ast: any, lines: string[], result: number[]): void {
    const visit = (node: any) => {
      if (!node || typeof node !== 'object') return;
      if (node.type === 'ExportNamedDeclaration' && node.loc) {
        for (let i = node.loc.start.line - 1; i <= node.loc.end.line - 1; i++) {
          result.push(i);
        }
      }
      if (node.type === 'ExportDefaultDeclaration' && node.loc) {
        for (let i = node.loc.start.line - 1; i <= node.loc.end.line - 1; i++) {
          result.push(i);
        }
      }
      for (const key of Object.keys(node)) {
        if (key === 'parent') continue;
        const child = node[key];
        if (Array.isArray(child)) {
          for (const c of child) {
            if (c && typeof c.type === 'string') visit(c);
          }
        } else if (child && typeof child.type === 'string') {
          visit(child);
        }
      }
    };
    visit(ast);
  }
}

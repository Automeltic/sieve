import { AnalysisRun, DeadCodeSuggestion, SourceFile, Symbol, Dependency } from '../types';
import path from 'path';
import fs from 'fs';
import { getLogger } from '../utils/logger';

export class ReportGenerator {
  generateTextReport(
    run: AnalysisRun,
    suggestions: DeadCodeSuggestion[],
    files: SourceFile[],
    symbols: Symbol[],
    dependencies: Dependency[],
    projectPath: string,
  ): string {
    const lines: string[] = [];
    lines.push('='.repeat(60));
    lines.push('SIEVE DEAD CODE ANALYSIS REPORT');
    lines.push('='.repeat(60));
    lines.push('');
    lines.push(`Run ID: ${run.id}`);
    lines.push(`Started: ${run.startedAt}`);
    lines.push(`Duration: ${run.durationMs}ms`);
    lines.push(`Files analyzed: ${run.totalFiles}`);
    lines.push(`Dead code suggestions: ${run.deadCodeCount}`);
    lines.push('');

    const byType = this.groupByType(suggestions);
    for (const [type, items] of Object.entries(byType)) {
      lines.push(`--- ${type.toUpperCase()} (${items.length}) ---`);
      for (const item of items) {
        const file = files.find(f => f.id === item.fileId);
        const filePath = file ? file.relativePath : 'unknown';
        const sym = item.symbolId ? symbols.find(s => s.id === item.symbolId) : null;
        const symName = sym ? sym.name : 'N/A';
        lines.push(`  [${(item.confidence * 100).toFixed(0)}%] ${filePath}:${symName}`);
        lines.push(`    ${item.reason}`);
      }
      lines.push('');
    }

    lines.push('='.repeat(60));
    lines.push(`Total savings estimate: ${this.estimateTotalSavings(suggestions, files, projectPath)} bytes`);
    lines.push('='.repeat(60));

    return lines.join('\n');
  }

  generateJsonReport(
    run: AnalysisRun,
    suggestions: DeadCodeSuggestion[],
    files: SourceFile[],
    symbols: Symbol[],
    dependencies: Dependency[],
  ): string {
    return JSON.stringify(
      {
        run: {
          id: run.id,
          startedAt: run.startedAt,
          finishedAt: run.finishedAt,
          totalFiles: run.totalFiles,
          deadCodeCount: run.deadCodeCount,
          durationMs: run.durationMs,
        },
        suggestions: suggestions.map(s => ({
          id: s.id,
          type: s.suggestionType,
          reason: s.reason,
          confidence: s.confidence,
          isApplied: s.isApplied,
          diffPreview: s.diffPreview,
        })),
        summary: {
          totalSuggestions: suggestions.length,
          byType: this.groupByType(suggestions),
        },
      },
      null,
      2,
    );
  }

  generateHtmlReport(
    run: AnalysisRun,
    suggestions: DeadCodeSuggestion[],
    files: SourceFile[],
    symbols: Symbol[],
    dependencies: Dependency[],
    projectPath: string,
  ): string {
    const byType = this.groupByType(suggestions);
    const suggestionsHtml = suggestions
      .map(
        s => `
      <div class="suggestion ${s.isApplied ? 'applied' : ''}">
        <div class="suggestion-header">
          <span class="badge badge-${s.suggestionType}">${s.suggestionType}</span>
          <span class="confidence">${(s.confidence * 100).toFixed(0)}% confidence</span>
          <span class="status ${s.isApplied ? 'applied' : 'pending'}">${s.isApplied ? 'Applied' : 'Pending'}</span>
        </div>
        <p class="reason">${s.reason}</p>
        ${s.diffPreview ? `<pre class="diff">${s.diffPreview}</pre>` : ''}
      </div>
    `,
      )
      .join('\n');

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Sieve Analysis Report</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0f172a; color: #e2e8f0; padding: 2rem; }
    .container { max-width: 960px; margin: 0 auto; }
    h1 { font-size: 2rem; margin-bottom: 0.5rem; color: #38bdf8; }
    .subtitle { color: #94a3b8; margin-bottom: 2rem; }
    .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 1rem; margin-bottom: 2rem; }
    .stat { background: #1e293b; padding: 1.5rem; border-radius: 0.5rem; }
    .stat-value { font-size: 2rem; font-weight: bold; color: #38bdf8; }
    .stat-label { color: #94a3b8; font-size: 0.875rem; }
    .suggestion { background: #1e293b; padding: 1rem; border-radius: 0.5rem; margin-bottom: 1rem; }
    .suggestion-header { display: flex; gap: 0.5rem; align-items: center; margin-bottom: 0.5rem; }
    .badge { padding: 0.25rem 0.5rem; border-radius: 0.25rem; font-size: 0.75rem; font-weight: 600; }
    .badge-unused-export { background: #f59e0b; color: #1e293b; }
    .badge-unused-import { background: #ef4444; color: #fff; }
    .badge-redundant-dep { background: #8b5cf6; color: #fff; }
    .confidence { color: #94a3b8; font-size: 0.875rem; }
    .status { margin-left: auto; font-size: 0.75rem; padding: 0.25rem 0.5rem; border-radius: 0.25rem; }
    .status.applied { background: #22c55e; color: #fff; }
    .status.pending { background: #f59e0b; color: #1e293b; }
    .reason { color: #cbd5e1; margin-bottom: 0.5rem; }
    .diff { background: #0f172a; padding: 0.75rem; border-radius: 0.25rem; font-family: 'Fira Code', monospace; font-size: 0.8rem; overflow-x: auto; color: #a5b4fc; }
    .applied { opacity: 0.6; }
  </style>
</head>
<body>
  <div class="container">
    <h1>Sieve Analysis Report</h1>
    <p class="subtitle">Run ${run.id} | ${run.totalFiles} files analyzed in ${run.durationMs}ms</p>
    <div class="stats">
      <div class="stat"><div class="stat-value">${run.totalFiles}</div><div class="stat-label">Files Analyzed</div></div>
      <div class="stat"><div class="stat-value">${run.deadCodeCount}</div><div class="stat-label">Dead Code Items</div></div>
      <div class="stat"><div class="stat-value">${run.durationMs}ms</div><div class="stat-label">Duration</div></div>
    </div>
    <h2>Suggestions</h2>
    ${suggestionsHtml}
  </div>
</body>
</html>`;
  }

  private groupByType(suggestions: DeadCodeSuggestion[]): Record<string, DeadCodeSuggestion[]> {
    const groups: Record<string, DeadCodeSuggestion[]> = {};
    for (const s of suggestions) {
      if (!groups[s.suggestionType]) groups[s.suggestionType] = [];
      groups[s.suggestionType].push(s);
    }
    return groups;
  }

  private estimateTotalSavings(
    suggestions: DeadCodeSuggestion[],
    files: SourceFile[],
    projectPath: string,
  ): number {
    let total = 0;
    for (const s of suggestions) {
      const file = files.find(f => f.id === s.fileId);
      if (file) {
        const filePath = path.join(projectPath, file.relativePath);
        if (fs.existsSync(filePath)) {
          const content = fs.readFileSync(filePath, 'utf-8');
          total += Buffer.byteLength(s.diffPreview, 'utf-8');
        }
      }
    }
    return total;
  }
}

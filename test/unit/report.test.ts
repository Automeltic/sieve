import { describe, it, expect } from 'vitest';
import { ReportGenerator } from '../../src/report/report-generator';
import { AnalysisRun, DeadCodeSuggestion, SourceFile, Symbol, Dependency } from '../../src/types';

describe('ReportGenerator', () => {
  const gen = new ReportGenerator();

  const run: AnalysisRun = {
    id: 'run-1',
    projectId: 'proj-1',
    startedAt: '2025-01-01T00:00:00Z',
    finishedAt: '2025-01-01T00:01:00Z',
    totalFiles: 10,
    deadCodeCount: 3,
    durationMs: 60000,
    configSnapshot: '{}',
  };

  const files: SourceFile[] = [
    { id: 'f-1', projectId: 'proj-1', relativePath: 'src/index.ts', contentHash: 'abc', lastAnalyzedAt: null },
    { id: 'f-2', projectId: 'proj-1', relativePath: 'src/utils.ts', contentHash: 'def', lastAnalyzedAt: null },
  ];

  const symbols: Symbol[] = [
    { id: 's-1', fileId: 'f-1', name: 'unusedFunc', kind: 'export', lineNumber: 5, isUsedStatically: false, isUsedDynamically: false },
    { id: 's-2', fileId: 'f-2', name: 'oldHelper', kind: 'export', lineNumber: 10, isUsedStatically: false, isUsedDynamically: false },
  ];

  const suggestions: DeadCodeSuggestion[] = [
    { id: 'sug-1', analysisRunId: 'run-1', fileId: 'f-1', symbolId: 's-1', suggestionType: 'unused-export', reason: 'unusedFunc is never used', diffPreview: '- export function unusedFunc() {}', confidence: 0.95, isApplied: false },
    { id: 'sug-2', analysisRunId: 'run-1', fileId: 'f-2', symbolId: 's-2', suggestionType: 'unused-export', reason: 'oldHelper is never used', diffPreview: '- export function oldHelper() {}', confidence: 0.9, isApplied: false },
    { id: 'sug-3', analysisRunId: 'run-1', fileId: 'f-1', symbolId: null, suggestionType: 'redundant-dep', reason: 'lodash is unused', diffPreview: 'Remove lodash', confidence: 0.8, isApplied: false },
  ];

  const deps: Dependency[] = [];

  it('generateTextReport includes run metadata', () => {
    const report = gen.generateTextReport(run, suggestions, files, symbols, deps, '/test');
    expect(report).toContain('SIEVE DEAD CODE ANALYSIS REPORT');
    expect(report).toContain('Run ID: run-1');
    expect(report).toContain('Files analyzed: 10');
    expect(report).toContain('Dead code suggestions: 3');
    expect(report).toContain('UNUSED-EXPORT');
    expect(report).toContain('REDUNDANT-DEP');
  });

  it('generateJsonReport returns valid JSON', () => {
    const json = gen.generateJsonReport(run, suggestions, files, symbols, deps);
    const parsed = JSON.parse(json);
    expect(parsed.run.id).toBe('run-1');
    expect(parsed.suggestions.length).toBe(3);
    expect(parsed.summary.byType['unused-export'].length).toBe(2);
  });

  it('generateHtmlReport returns valid HTML', () => {
    const html = gen.generateHtmlReport(run, suggestions, files, symbols, deps, '/test');
    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('Sieve Analysis Report');
    expect(html).toContain('unusedFunc is never used');
    expect(html).toContain('badge-unused-export');
    expect(html).toContain('badge-redundant-dep');
  });
});

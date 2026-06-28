export interface SieveConfig {
  include: string[];
  exclude: string[];
  dynamicAnalysis: boolean;
  output: 'text' | 'json' | 'html';
  dbPath: string;
  uiPort: number;
  logLevel: 'debug' | 'info' | 'warn' | 'error';
  plugins: string[];
  ignorePatterns: string[];
  threshold: number;
  telemetry: boolean;
}

export interface SourceFile {
  id: string;
  projectId: string;
  relativePath: string;
  contentHash: string;
  lastAnalyzedAt: string | null;
}

export interface Symbol {
  id: string;
  fileId: string;
  name: string;
  kind: 'export' | 'import' | 'variable' | 'function' | 'class' | 'interface' | 'type';
  lineNumber: number;
  isUsedStatically: boolean;
  isUsedDynamically: boolean;
}

export interface Dependency {
  id: string;
  sourceFileId: string;
  targetFileId: string;
  importType: 'static' | 'dynamic' | 'require';
}

export interface UsageRecord {
  id: string;
  symbolId: string;
  timestamp: string;
  callStack: string;
  context: string;
}

export interface DeadCodeSuggestion {
  id: string;
  analysisRunId: string;
  fileId: string;
  symbolId: string | null;
  suggestionType: 'unused-export' | 'unused-import' | 'redundant-dep';
  reason: string;
  diffPreview: string;
  confidence: number;
  isApplied: boolean;
}

export interface Patch {
  id: string;
  projectId: string;
  branchName: string;
  commitHash: string;
  status: 'pending' | 'applied' | 'rolled-back';
  createdAt: string;
}

export interface AnalysisRun {
  id: string;
  projectId: string;
  startedAt: string;
  finishedAt: string | null;
  totalFiles: number;
  deadCodeCount: number;
  durationMs: number | null;
  configSnapshot: string;
}

export interface PluginRule {
  name: string;
  version: string;
  description: string;
  visit: (node: any, filePath: string, context: RuleContext) => RuleResult[];
}

export interface RuleContext {
  symbolTable: Map<string, Symbol>;
  fileContent: string;
  ast: any;
}

export interface RuleResult {
  type: 'unused-export' | 'unused-import' | 'redundant-dep' | 'custom';
  symbolName?: string;
  filePath: string;
  lineNumber: number;
  reason: string;
  confidence: number;
  diffPreview?: string;
}

export interface AnalysisResult {
  run: AnalysisRun;
  suggestions: DeadCodeSuggestion[];
  files: SourceFile[];
  symbols: Symbol[];
  dependencies: Dependency[];
}

export interface DiffHunk {
  oldStart: number;
  oldLines: number;
  newStart: number;
  newLines: number;
  content: string;
}

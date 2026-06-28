import { create } from 'zustand';
import ky from 'ky';

const api = ky.create({ prefixUrl: '/api' });

export interface Suggestion {
  id: string;
  analysis_run_id: string;
  file_id: string;
  symbol_id: string | null;
  suggestion_type: 'unused-export' | 'unused-import' | 'redundant-dep';
  reason: string;
  diff_preview: string;
  confidence: number;
  is_applied: number;
  relative_path?: string;
}

export interface AnalysisRun {
  id: string;
  project_id: string;
  started_at: string;
  finished_at: string | null;
  total_files: number;
  dead_code_count: number;
  duration_ms: number | null;
  config_snapshot: string;
}

export interface Patch {
  id: string;
  project_id: string;
  branch_name: string;
  commit_hash: string;
  status: 'pending' | 'applied' | 'rolled-back';
  created_at: string;
}

interface Store {
  currentRun: AnalysisRun | null;
  suggestions: Suggestion[];
  selectedSuggestions: Set<string>;
  patches: Patch[];
  runs: AnalysisRun[];
  loading: boolean;
  error: string | null;
  setCurrentRun: (run: AnalysisRun) => void;
  setSuggestions: (suggestions: Suggestion[]) => void;
  toggleSuggestion: (id: string) => void;
  selectAll: () => void;
  deselectAll: () => void;
  fetchRuns: (projectId: string) => Promise<void>;
  fetchSuggestions: (runId: string, type?: string) => Promise<void>;
  fetchPatches: (projectId: string) => Promise<void>;
  createPatch: (suggestionIds: string[], projectPath: string, runId: string) => Promise<string>;
  applyPatch: (patchId: string, projectPath: string) => Promise<void>;
  rollbackPatch: (patchId: string, projectPath: string) => Promise<void>;
  runAnalysis: (projectPath: string) => Promise<string>;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
}

export const useStore = create<Store>((set, get) => ({
  currentRun: null,
  suggestions: [],
  selectedSuggestions: new Set(),
  patches: [],
  runs: [],
  loading: false,
  error: null,

  setCurrentRun: (run) => set({ currentRun: run }),

  setSuggestions: (suggestions) => set({ suggestions }),

  toggleSuggestion: (id) => {
    const selected = new Set(get().selectedSuggestions);
    if (selected.has(id)) {
      selected.delete(id);
    } else {
      selected.add(id);
    }
    set({ selectedSuggestions: selected });
  },

  selectAll: () => {
    set({ selectedSuggestions: new Set(get().suggestions.map(s => s.id)) });
  },

  deselectAll: () => {
    set({ selectedSuggestions: new Set() });
  },

  fetchRuns: async (projectId) => {
    set({ loading: true, error: null });
    try {
      const data: any = await api.get('analysis-runs', { searchParams: { projectId } }).json();
      set({ runs: data.runs, loading: false });
    } catch (err: any) {
      set({ error: err.message, loading: false });
    }
  },

  fetchSuggestions: async (runId, type) => {
    set({ loading: true, error: null });
    try {
      const params: any = { runId };
      if (type) params.type = type;
      const data: any = await api.get('suggestions', { searchParams: params }).json();
      set({ suggestions: data.suggestions, loading: false });
    } catch (err: any) {
      set({ error: err.message, loading: false });
    }
  },

  fetchPatches: async (projectId) => {
    set({ loading: true, error: null });
    try {
      const data: any = await api.get('patches', { searchParams: { projectId } }).json();
      set({ patches: data.patches, loading: false });
    } catch (err: any) {
      set({ error: err.message, loading: false });
    }
  },

  createPatch: async (suggestionIds, projectPath, runId) => {
    set({ loading: true, error: null });
    try {
      const data: any = await api.post('patches', { json: { suggestionIds, projectPath, runId } }).json();
      set({ loading: false });
      return data.patchId;
    } catch (err: any) {
      set({ error: err.message, loading: false });
      throw err;
    }
  },

  applyPatch: async (patchId, projectPath) => {
    set({ loading: true, error: null });
    try {
      await api.post(`patches/${patchId}/apply`, { json: { projectPath } }).json();
      set({ loading: false });
    } catch (err: any) {
      set({ error: err.message, loading: false });
      throw err;
    }
  },

  rollbackPatch: async (patchId, projectPath) => {
    set({ loading: true, error: null });
    try {
      await api.post(`patches/${patchId}/rollback`, { json: { projectPath } }).json();
      set({ loading: false });
    } catch (err: any) {
      set({ error: err.message, loading: false });
      throw err;
    }
  },

  runAnalysis: async (projectPath) => {
    set({ loading: true, error: null });
    try {
      const data: any = await api.post('analyze', { json: { projectPath } }).json();
      set({ loading: false });
      return data.runId;
    } catch (err: any) {
      set({ error: err.message, loading: false });
      throw err;
    }
  },

  setLoading: (loading) => set({ loading }),
  setError: (error) => set({ error }),
}));

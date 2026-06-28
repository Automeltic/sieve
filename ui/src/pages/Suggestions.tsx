import { useEffect, useState } from 'react';
import { useStore } from '../stores/useStore';
import SuggestionCard from '../components/SuggestionCard';
import { Filter, GitBranch, CheckSquare, Square } from 'lucide-react';

export default function Suggestions() {
  const {
    suggestions,
    runs,
    selectedSuggestions,
    toggleSuggestion,
    selectAll,
    deselectAll,
    fetchRuns,
    fetchSuggestions,
    createPatch,
    loading,
  } = useStore();
  const [filterType, setFilterType] = useState<string>('');
  const [selectedRunId, setSelectedRunId] = useState<string>('');

  useEffect(() => {
    const stored = localStorage.getItem('sieve-project-id');
    if (stored) {
      fetchRuns(stored);
    }
  }, []);

  useEffect(() => {
    if (runs.length > 0 && !selectedRunId) {
      setSelectedRunId(runs[0].id);
      fetchSuggestions(runs[0].id);
    }
  }, [runs]);

  const handleRunChange = (runId: string) => {
    setSelectedRunId(runId);
    fetchSuggestions(runId, filterType || undefined);
  };

  const handleFilterChange = (type: string) => {
    setFilterType(type);
    if (selectedRunId) {
      fetchSuggestions(selectedRunId, type || undefined);
    }
  };

  const handleCreatePatch = async () => {
    if (selectedSuggestions.size === 0) return;
    try {
      const projectPath = (document.querySelector('input[type="text"]') as HTMLInputElement)?.value || process.cwd();
      await createPatch(Array.from(selectedSuggestions), projectPath, selectedRunId);
      deselectAll();
    } catch (err) {
      // handled by store
    }
  };

  const filteredSuggestions = filterType
    ? suggestions.filter((s) => s.suggestion_type === filterType)
    : suggestions;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Suggestions</h1>
          <p className="text-sm text-slate-400 mt-1">Review and select dead code to remove</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={selectedSuggestions.size === suggestions.length ? deselectAll : selectAll}
            className="flex items-center gap-2 px-3 py-2 text-sm text-slate-300 hover:text-white transition-colors"
          >
            {selectedSuggestions.size === suggestions.length ? (
              <Square className="w-4 h-4" />
            ) : (
              <CheckSquare className="w-4 h-4" />
            )}
            {selectedSuggestions.size === suggestions.length ? 'Deselect All' : 'Select All'}
          </button>
          <button
            onClick={handleCreatePatch}
            disabled={selectedSuggestions.size === 0 || loading}
            className="flex items-center gap-2 px-4 py-2 bg-sieve-600 hover:bg-sieve-700 text-white rounded-lg text-sm transition-colors disabled:opacity-50"
          >
            <GitBranch className="w-4 h-4" />
            Create Patch ({selectedSuggestions.size})
          </button>
        </div>
      </div>

      <div className="flex items-center gap-3 mb-4">
        <div className="flex items-center gap-2 bg-slate-800 border border-slate-700 rounded-lg px-3 py-2">
          <Filter className="w-4 h-4 text-slate-400" />
          <select
            value={filterType}
            onChange={(e) => handleFilterChange(e.target.value)}
            className="bg-transparent text-sm text-slate-200 outline-none"
          >
            <option value="">All Types</option>
            <option value="unused-export">Unused Exports</option>
            <option value="unused-import">Unused Imports</option>
            <option value="redundant-dep">Redundant Dependencies</option>
          </select>
        </div>
        <select
          value={selectedRunId}
          onChange={(e) => handleRunChange(e.target.value)}
          className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-200 outline-none"
        >
          {runs.map((r) => (
            <option key={r.id} value={r.id}>
              Run {r.id.slice(0, 8)} - {new Date(r.started_at).toLocaleDateString()}
            </option>
          ))}
        </select>
        <span className="text-sm text-slate-400">{filteredSuggestions.length} suggestions</span>
      </div>

      <div className="space-y-3">
        {filteredSuggestions.map((s) => (
          <SuggestionCard
            key={s.id}
            suggestion={s}
            selected={selectedSuggestions.has(s.id)}
            onToggle={toggleSuggestion}
          />
        ))}
        {filteredSuggestions.length === 0 && (
          <div className="text-center py-12 text-slate-500">
            <p>No suggestions match the current filter.</p>
          </div>
        )}
      </div>
    </div>
  );
}

import { useParams, Link } from 'react-router-dom';
import { useEffect } from 'react';
import { useStore } from '../stores/useStore';
import SuggestionCard from '../components/SuggestionCard';
import { ArrowLeft } from 'lucide-react';

export default function AnalysisDetail() {
  const { runId } = useParams<{ runId: string }>();
  const { suggestions, fetchSuggestions, selectedSuggestions, toggleSuggestion, loading } = useStore();

  useEffect(() => {
    if (runId) {
      fetchSuggestions(runId);
    }
  }, [runId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-slate-400">Loading...</div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center gap-4 mb-6">
        <Link to="/" className="text-slate-400 hover:text-white transition-colors">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div>
          <h1 className="text-2xl font-bold text-white">Analysis Details</h1>
          <p className="text-sm text-slate-400">Run ID: {runId}</p>
        </div>
      </div>

      <div className="mb-4 flex items-center gap-2">
        <span className="text-sm text-slate-400">
          {suggestions.length} suggestions found
        </span>
        <span className="text-sm text-slate-500">|</span>
        <span className="text-sm text-slate-400">
          {selectedSuggestions.size} selected
        </span>
      </div>

      <div className="space-y-3">
        {suggestions.map((s) => (
          <SuggestionCard
            key={s.id}
            suggestion={s}
            selected={selectedSuggestions.has(s.id)}
            onToggle={toggleSuggestion}
          />
        ))}
        {suggestions.length === 0 && (
          <div className="text-center py-12 text-slate-500">
            <p>No suggestions found for this analysis run.</p>
          </div>
        )}
      </div>
    </div>
  );
}

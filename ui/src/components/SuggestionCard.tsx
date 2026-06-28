import { Suggestion } from '../stores/useStore';

interface Props {
  suggestion: Suggestion;
  selected: boolean;
  onToggle: (id: string) => void;
}

const typeColors: Record<string, string> = {
  'unused-export': 'bg-amber-500/20 text-amber-400 border-amber-500/30',
  'unused-import': 'bg-red-500/20 text-red-400 border-red-500/30',
  'redundant-dep': 'bg-purple-500/20 text-purple-400 border-purple-500/30',
};

const typeLabels: Record<string, string> = {
  'unused-export': 'Unused Export',
  'unused-import': 'Unused Import',
  'redundant-dep': 'Redundant Dep',
};

export default function SuggestionCard({ suggestion, selected, onToggle }: Props) {
  return (
    <div
      className={`border rounded-lg p-4 transition-colors cursor-pointer ${
        selected
          ? 'border-sieve-500 bg-sieve-500/10'
          : 'border-slate-700 bg-slate-800 hover:border-slate-600'
      } ${suggestion.is_applied ? 'opacity-50' : ''}`}
      onClick={() => onToggle(suggestion.id)}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-2">
            <span
              className={`text-xs font-medium px-2 py-0.5 rounded border ${
                typeColors[suggestion.suggestion_type] || 'bg-slate-600 text-slate-300'
              }`}
            >
              {typeLabels[suggestion.suggestion_type] || suggestion.suggestion_type}
            </span>
            <span className="text-xs text-slate-400">
              {(suggestion.confidence * 100).toFixed(0)}% confidence
            </span>
            {suggestion.is_applied ? (
              <span className="text-xs bg-green-500/20 text-green-400 px-2 py-0.5 rounded">
                Applied
              </span>
            ) : null}
          </div>
          <p className="text-sm text-slate-200">{suggestion.reason}</p>
          {suggestion.relative_path && (
            <p className="text-xs text-slate-500 mt-1">{suggestion.relative_path}</p>
          )}
        </div>
        <div
          className={`w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0 ${
            selected ? 'border-sieve-500 bg-sieve-500' : 'border-slate-600'
          }`}
        >
          {selected && (
            <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
            </svg>
          )}
        </div>
      </div>
      {suggestion.diff_preview && (
        <pre className="mt-3 p-2 bg-slate-900 rounded text-xs text-slate-400 overflow-x-auto">
          {suggestion.diff_preview}
        </pre>
      )}
    </div>
  );
}

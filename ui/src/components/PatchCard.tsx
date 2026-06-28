import { Patch } from '../stores/useStore';

interface Props {
  patch: Patch;
  onApply: (id: string) => void;
  onRollback: (id: string) => void;
}

const statusColors: Record<string, string> = {
  pending: 'bg-amber-500/20 text-amber-400',
  applied: 'bg-green-500/20 text-green-400',
  'rolled-back': 'bg-red-500/20 text-red-400',
};

export default function PatchCard({ patch, onApply, onRollback }: Props) {
  return (
    <div className="border border-slate-700 bg-slate-800 rounded-lg p-4">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-slate-200">Patch {patch.id.slice(0, 8)}</span>
          <span className={`text-xs px-2 py-0.5 rounded ${statusColors[patch.status]}`}>
            {patch.status}
          </span>
        </div>
        <span className="text-xs text-slate-500">{new Date(patch.created_at).toLocaleString()}</span>
      </div>
      <div className="text-xs text-slate-400 space-y-1">
        <p>Branch: {patch.branch_name || 'N/A'}</p>
        <p>Commit: {patch.commit_hash ? patch.commit_hash.slice(0, 12) : 'N/A'}</p>
      </div>
      <div className="flex gap-2 mt-3">
        {patch.status === 'pending' && (
          <button
            onClick={() => onApply(patch.id)}
            className="text-xs px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white rounded transition-colors"
          >
            Apply
          </button>
        )}
        {patch.status === 'applied' && (
          <button
            onClick={() => onRollback(patch.id)}
            className="text-xs px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded transition-colors"
          >
            Rollback
          </button>
        )}
      </div>
    </div>
  );
}

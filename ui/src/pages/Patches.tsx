import { useEffect } from 'react';
import { useStore } from '../stores/useStore';
import PatchCard from '../components/PatchCard';
import { GitBranch } from 'lucide-react';

export default function Patches() {
  const { patches, fetchPatches, applyPatch, rollbackPatch, loading } = useStore();

  useEffect(() => {
    const stored = localStorage.getItem('sieve-project-id');
    if (stored) {
      fetchPatches(stored);
    }
  }, []);

  const handleApply = async (id: string) => {
    try {
      const projectPath = process.cwd();
      await applyPatch(id, projectPath);
      const stored = localStorage.getItem('sieve-project-id');
      if (stored) fetchPatches(stored);
    } catch (err) {
      // handled by store
    }
  };

  const handleRollback = async (id: string) => {
    try {
      const projectPath = process.cwd();
      await rollbackPatch(id, projectPath);
      const stored = localStorage.getItem('sieve-project-id');
      if (stored) fetchPatches(stored);
    } catch (err) {
      // handled by store
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Patches</h1>
          <p className="text-sm text-slate-400 mt-1">Manage transactional dead code patches</p>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-12 text-slate-500">Loading...</div>
      ) : patches.length === 0 ? (
        <div className="text-center py-20 text-slate-500">
          <GitBranch className="w-12 h-12 mx-auto mb-4 opacity-50" />
          <p className="text-lg">No patches yet</p>
          <p className="text-sm mt-1">Select suggestions and create a patch from the Suggestions page</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {patches.map((p) => (
            <PatchCard key={p.id} patch={p} onApply={handleApply} onRollback={handleRollback} />
          ))}
        </div>
      )}
    </div>
  );
}

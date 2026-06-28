import { useEffect, useState } from 'react';
import { useStore } from '../stores/useStore';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { Zap, FileSearch, GitBranch, AlertTriangle } from 'lucide-react';

const COLORS = ['#f59e0b', '#ef4444', '#8b5cf6'];

export default function Dashboard() {
  const { runs, suggestions, fetchRuns, fetchSuggestions, runAnalysis, loading, error } = useStore();
  const [projectPath, setProjectPath] = useState(process.cwd());

  useEffect(() => {
    const stored = localStorage.getItem('sieve-project-id');
    if (stored) {
      fetchRuns(stored);
    }
  }, []);

  const latestRun = runs[0];

  useEffect(() => {
    if (latestRun) {
      fetchSuggestions(latestRun.id);
    }
  }, [latestRun?.id]);

  const byType = suggestions.reduce(
    (acc, s) => {
      acc[s.suggestion_type] = (acc[s.suggestion_type] || 0) + 1;
      return acc;
    },
    {} as Record<string, number>,
  );

  const chartData = Object.entries(byType).map(([name, value]) => ({ name, value }));
  const pieData = Object.entries(byType).map(([name, value]) => ({ name, value }));

  const handleAnalyze = async () => {
    try {
      const runId = await runAnalysis(projectPath);
      if (runId) {
        const stored = localStorage.getItem('sieve-project-id');
        if (stored) fetchRuns(stored);
      }
    } catch (err) {
      // error is set in store
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Dashboard</h1>
          <p className="text-sm text-slate-400 mt-1">Overview of dead code analysis</p>
        </div>
        <div className="flex items-center gap-3">
          <input
            type="text"
            value={projectPath}
            onChange={(e) => setProjectPath(e.target.value)}
            placeholder="Project path"
            className="bg-slate-800 border border-slate-700 rounded px-3 py-2 text-sm text-slate-200 w-64"
          />
          <button
            onClick={handleAnalyze}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2 bg-sieve-600 hover:bg-sieve-700 text-white rounded-lg text-sm transition-colors disabled:opacity-50"
          >
            <Zap className="w-4 h-4" />
            {loading ? 'Analyzing...' : 'Run Analysis'}
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-500/20 border border-red-500/30 rounded-lg text-sm text-red-400 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4" />
          {error}
        </div>
      )}

      {latestRun ? (
        <>
          <div className="grid grid-cols-4 gap-4 mb-6">
            <div className="bg-slate-800 border border-slate-700 rounded-lg p-4">
              <div className="flex items-center gap-2 text-slate-400 text-sm mb-1">
                <FileSearch className="w-4 h-4" />
                Files Analyzed
              </div>
              <div className="text-2xl font-bold text-white">{latestRun.total_files}</div>
            </div>
            <div className="bg-slate-800 border border-slate-700 rounded-lg p-4">
              <div className="flex items-center gap-2 text-slate-400 text-sm mb-1">
                <AlertTriangle className="w-4 h-4" />
                Dead Code Items
              </div>
              <div className="text-2xl font-bold text-amber-400">{latestRun.dead_code_count}</div>
            </div>
            <div className="bg-slate-800 border border-slate-700 rounded-lg p-4">
              <div className="flex items-center gap-2 text-slate-400 text-sm mb-1">
                <Zap className="w-4 h-4" />
                Duration
              </div>
              <div className="text-2xl font-bold text-white">{latestRun.duration_ms}ms</div>
            </div>
            <div className="bg-slate-800 border border-slate-700 rounded-lg p-4">
              <div className="flex items-center gap-2 text-slate-400 text-sm mb-1">
                <GitBranch className="w-4 h-4" />
                Suggestions
              </div>
              <div className="text-2xl font-bold text-sieve-400">{suggestions.length}</div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-6">
            <div className="bg-slate-800 border border-slate-700 rounded-lg p-4">
              <h3 className="text-sm font-medium text-slate-300 mb-4">By Type</h3>
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                  <XAxis dataKey="name" stroke="#94a3b8" fontSize={12} />
                  <YAxis stroke="#94a3b8" fontSize={12} />
                  <Tooltip
                    contentStyle={{ background: '#1e293b', border: '1px solid #334155', borderRadius: '8px' }}
                    labelStyle={{ color: '#e2e8f0' }}
                  />
                  <Bar dataKey="value" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="bg-slate-800 border border-slate-700 rounded-lg p-4">
              <h3 className="text-sm font-medium text-slate-300 mb-4">Distribution</h3>
              <ResponsiveContainer width="100%" height={250}>
                <PieChart>
                  <Pie
                    data={pieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={100}
                    paddingAngle={5}
                    dataKey="value"
                    label={({ name, value }) => `${name}: ${value}`}
                  >
                    {pieData.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{ background: '#1e293b', border: '1px solid #334155', borderRadius: '8px' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      ) : (
        <div className="text-center py-20 text-slate-500">
          <FileSearch className="w-12 h-12 mx-auto mb-4 opacity-50" />
          <p className="text-lg">No analysis runs yet</p>
          <p className="text-sm mt-1">Enter a project path and click "Run Analysis" to get started</p>
        </div>
      )}
    </div>
  );
}

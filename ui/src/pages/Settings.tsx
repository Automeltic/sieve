import { useState } from 'react';
import { Settings as SettingsIcon, Save } from 'lucide-react';

export default function Settings() {
  const [includePatterns, setIncludePatterns] = useState('src/**/*.{js,jsx,ts,tsx}');
  const [excludePatterns, setExcludePatterns] = useState('node_modules,dist,.git');
  const [threshold, setThreshold] = useState('0');
  const [dynamicAnalysis, setDynamicAnalysis] = useState(false);
  const [saved, setSaved] = useState(false);

  const handleSave = () => {
    const config = {
      include: includePatterns.split(',').map((s) => s.trim()),
      exclude: excludePatterns.split(',').map((s) => s.trim()),
      threshold: parseInt(threshold, 10),
      dynamicAnalysis,
    };
    localStorage.setItem('sieve-config', JSON.stringify(config));
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Settings</h1>
          <p className="text-sm text-slate-400 mt-1">Configure Sieve analysis options</p>
        </div>
        <button
          onClick={handleSave}
          className="flex items-center gap-2 px-4 py-2 bg-sieve-600 hover:bg-sieve-700 text-white rounded-lg text-sm transition-colors"
        >
          <Save className="w-4 h-4" />
          {saved ? 'Saved!' : 'Save Settings'}
        </button>
      </div>

      <div className="max-w-2xl space-y-6">
        <div className="bg-slate-800 border border-slate-700 rounded-lg p-4">
          <label className="block text-sm font-medium text-slate-300 mb-2">Include Patterns</label>
          <input
            type="text"
            value={includePatterns}
            onChange={(e) => setIncludePatterns(e.target.value)}
            className="w-full bg-slate-900 border border-slate-600 rounded px-3 py-2 text-sm text-slate-200"
          />
          <p className="text-xs text-slate-500 mt-1">Comma-separated glob patterns for files to analyze</p>
        </div>

        <div className="bg-slate-800 border border-slate-700 rounded-lg p-4">
          <label className="block text-sm font-medium text-slate-300 mb-2">Exclude Patterns</label>
          <input
            type="text"
            value={excludePatterns}
            onChange={(e) => setExcludePatterns(e.target.value)}
            className="w-full bg-slate-900 border border-slate-600 rounded px-3 py-2 text-sm text-slate-200"
          />
          <p className="text-xs text-slate-500 mt-1">Comma-separated glob patterns for files to exclude</p>
        </div>

        <div className="bg-slate-800 border border-slate-700 rounded-lg p-4">
          <label className="block text-sm font-medium text-slate-300 mb-2">Dead Code Threshold</label>
          <input
            type="number"
            value={threshold}
            onChange={(e) => setThreshold(e.target.value)}
            className="w-full bg-slate-900 border border-slate-600 rounded px-3 py-2 text-sm text-slate-200"
          />
          <p className="text-xs text-slate-500 mt-1">Fail CI if dead code count exceeds this value (0 = no threshold)</p>
        </div>

        <div className="bg-slate-800 border border-slate-700 rounded-lg p-4">
          <label className="flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={dynamicAnalysis}
              onChange={(e) => setDynamicAnalysis(e.target.checked)}
              className="w-4 h-4 rounded border-slate-600 bg-slate-900 text-sieve-500"
            />
            <div>
              <span className="text-sm font-medium text-slate-300">Enable Dynamic Analysis</span>
              <p className="text-xs text-slate-500">Track runtime usage via instrumentation hooks</p>
            </div>
          </label>
        </div>
      </div>
    </div>
  );
}

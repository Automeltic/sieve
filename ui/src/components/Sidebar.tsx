import { NavLink } from 'react-router-dom';
import { BarChart3, FileSearch, GitBranch, Settings, Zap } from 'lucide-react';

const navItems = [
  { to: '/', icon: BarChart3, label: 'Dashboard' },
  { to: '/suggestions', icon: FileSearch, label: 'Suggestions' },
  { to: '/patches', icon: GitBranch, label: 'Patches' },
  { to: '/settings', icon: Settings, label: 'Settings' },
];

export default function Sidebar() {
  return (
    <aside className="w-64 bg-slate-800 border-r border-slate-700 flex flex-col">
      <div className="p-4 border-b border-slate-700">
        <div className="flex items-center gap-2">
          <Zap className="w-6 h-6 text-sieve-400" />
          <h1 className="text-xl font-bold text-white">Sieve</h1>
        </div>
        <p className="text-xs text-slate-400 mt-1">Dead Code Analysis</p>
      </div>
      <nav className="flex-1 p-2 space-y-1">
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${
                isActive
                  ? 'bg-sieve-600/20 text-sieve-400'
                  : 'text-slate-300 hover:bg-slate-700/50'
              }`
            }
          >
            <item.icon className="w-4 h-4" />
            {item.label}
          </NavLink>
        ))}
      </nav>
      <div className="p-4 border-t border-slate-700">
        <p className="text-xs text-slate-500">Sieve v1.0.0</p>
      </div>
    </aside>
  );
}

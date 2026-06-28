import { Routes, Route, Navigate } from 'react-router-dom';
import Sidebar from './components/Sidebar';
import Dashboard from './pages/Dashboard';
import AnalysisDetail from './pages/AnalysisDetail';
import Suggestions from './pages/Suggestions';
import Patches from './pages/Patches';
import Settings from './pages/Settings';

export default function App() {
  return (
    <div className="flex h-screen bg-slate-900">
      <Sidebar />
      <main className="flex-1 overflow-auto p-6">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/analysis/:runId" element={<AnalysisDetail />} />
          <Route path="/suggestions" element={<Suggestions />} />
          <Route path="/patches" element={<Patches />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}

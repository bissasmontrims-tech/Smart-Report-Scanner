import { Navigate, Route, Routes } from 'react-router-dom';
import { useApp } from './hooks/useApp.jsx';
import Layout from './layouts/Layout.jsx';
import Login from './pages/Login.jsx';
import Import from './pages/Import.jsx';
import Reports from './pages/Reports.jsx';
import History from './pages/History.jsx';
import Settings from './pages/Settings.jsx';
import { Spinner } from './components/ui.jsx';

export default function App() {
  const { user, meta, loading } = useApp();
  if (loading) return <div className="flex h-screen items-center justify-center"><Spinner size={32} /></div>;
  if (!user) return <Login />;
  if (!meta) return <div className="flex h-screen items-center justify-center"><Spinner size={32} /></div>;
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Navigate to="/import" replace />} />
        <Route path="/import" element={<Import />} />
        <Route path="/reports" element={<Reports />} />
        <Route path="/history" element={<History />} />
        <Route path="/settings" element={user.role === 'admin' ? <Settings /> : <Navigate to="/import" replace />} />
        <Route path="*" element={<Navigate to="/import" replace />} />
      </Routes>
    </Layout>
  );
}

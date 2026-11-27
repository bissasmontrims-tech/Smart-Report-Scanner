import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle, Info } from 'lucide-react';
import { api } from '../services/api.js';

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

export function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toasts, setToasts] = useState([]);
  const [dark, setDark] = useState(() => localStorage.getItem('theme') === 'dark');

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('theme', dark ? 'dark' : 'light');
  }, [dark]);

  const toast = useCallback((message, type = 'info') => {
    const id = Math.random().toString(36).slice(2);
    setToasts((t) => [...t, { id, message, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), type === 'error' ? 7000 : 3500);
  }, []);

  const boot = useCallback(async () => {
    try {
      const { user: u } = await api('/api/auth/me');
      setUser(u);
      if (u) setMeta(await api('/api/sections'));
    } catch { setUser(null); } finally { setLoading(false); }
  }, []);
  useEffect(() => { boot(); }, [boot]);

  useEffect(() => {
    const h = () => { setUser(null); setMeta(null); };
    window.addEventListener('srs:unauthorized', h);
    return () => window.removeEventListener('srs:unauthorized', h);
  }, []);

  const login = async (username, password) => {
    const { user: u } = await api('/api/auth/login', { method: 'POST', body: { username, password } });
    setMeta(await api('/api/sections'));
    setUser(u);
  };
  const logout = async () => {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setUser(null); setMeta(null);
  };

  const icons = { success: CheckCircle2, error: AlertCircle, info: Info };
  const colors = { success: 'bg-emerald-600', error: 'bg-red-600', info: 'bg-slate-800' };

  return (
    <Ctx.Provider value={{ user, meta, loading, login, logout, toast, dark, setDark }}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-[min(92vw,360px)] flex-col gap-2">
        {toasts.map((t) => {
          const Icon = icons[t.type] || Info;
          return (
            <div key={t.id} className={`pointer-events-auto flex items-start gap-2 rounded-xl px-4 py-3 text-sm text-white shadow-lg transition ${colors[t.type] || colors.info}`}>
              <Icon size={18} className="mt-0.5 shrink-0" /><span>{t.message}</span>
            </div>
          );
        })}
      </div>
    </Ctx.Provider>
  );
}

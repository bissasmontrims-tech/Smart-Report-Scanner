import { useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Menu, Moon, Sun, LogOut, ScanLine, Table2, History, Settings as Cog, ChevronDown, X } from 'lucide-react';
import { useApp } from '../hooks/useApp.jsx';

export default function Layout({ children }) {
  const { user, meta, logout, dark, setDark } = useApp();
  const [open, setOpen] = useState(false);
  const [secOpen, setSecOpen] = useState(false);
  const loc = useLocation();
  const activeSection = new URLSearchParams(loc.search).get('section');

  const items = [
    { to: '/import', label: 'Import Report', icon: ScanLine },
    { to: '/reports', label: 'All Reports', icon: Table2 },
    { to: '/history', label: 'Import History', icon: History },
    ...(user.role === 'admin' ? [{ to: '/settings', label: 'Settings', icon: Cog }] : []),
  ];
  const link = ({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${isActive ? 'bg-brand-800 text-white' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'}`;

  const nav = (
    <nav className="flex h-full flex-col">
      <div className="mb-6 flex items-center gap-2 px-2">
        <img src="/favicon.svg" alt="" className="h-9 w-9" />
        <div className="leading-tight"><div className="font-bold text-brand-900 dark:text-white">Smart Report</div><div className="text-xs text-slate-500">Scanner</div></div>
      </div>
      <div className="flex-1 space-y-1 overflow-auto">
        {items.map(({ to, label, icon: Icon }) => (
          <div key={to}>
            <NavLink to={to} className={link} onClick={() => setOpen(false)}><Icon size={18} />{label}
              {to === '/reports' && (
                <ChevronDown size={14} className={`ml-auto transition ${secOpen ? 'rotate-180' : ''}`} onClick={(e) => { e.preventDefault(); setSecOpen(!secOpen); }} />
              )}
            </NavLink>
            {to === '/reports' && secOpen && (
              <div className="ml-4 mt-1 space-y-0.5 border-l border-slate-200 pl-3 dark:border-slate-700">
                {meta.sections.map((s) => (
                  <Link key={s} to={`/reports?section=${encodeURIComponent(s)}`} onClick={() => setOpen(false)}
                    className={`block rounded-lg px-2 py-1 text-[13px] hover:bg-slate-100 dark:hover:bg-slate-800 ${activeSection === s ? 'font-semibold text-brand-700 dark:text-brand-300' : 'text-slate-500'}`}>{s}</Link>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="mt-4 border-t border-slate-200 pt-3 dark:border-slate-800">
        <div className="mb-2 px-2 text-xs text-slate-500">Signed in as <b>{user.username}</b> ({user.role})</div>
        <div className="flex gap-2">
          <button className="btn btn-ghost flex-1" onClick={() => setDark(!dark)}>{dark ? <Sun size={16} /> : <Moon size={16} />}{dark ? 'Light' : 'Dark'}</button>
          <button className="btn btn-ghost flex-1" onClick={logout}><LogOut size={16} />Logout</button>
        </div>
      </div>
    </nav>
  );

  return (
    <div className="min-h-screen lg:flex">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 lg:block">{nav}</aside>
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900 lg:hidden">
        <button onClick={() => setOpen(true)}><Menu /></button>
        <span className="font-bold text-brand-900 dark:text-white">Smart Report Scanner</span>
        <button onClick={() => setDark(!dark)}>{dark ? <Sun size={20} /> : <Moon size={20} />}</button>
      </header>
      {open && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 lg:hidden" onClick={() => setOpen(false)}>
          <div className="h-full w-72 bg-white p-4 dark:bg-slate-900" onClick={(e) => e.stopPropagation()}>
            <button className="mb-2" onClick={() => setOpen(false)}><X /></button>{nav}
          </div>
        </div>
      )}
      <main className="min-w-0 flex-1 p-4 md:p-6 lg:p-8">{children}</main>
    </div>
  );
}

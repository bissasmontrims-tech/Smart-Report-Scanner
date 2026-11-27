import { useCallback, useEffect, useState } from 'react';
import { KeyRound, Trash2, UserPlus, ShieldAlert, Power } from 'lucide-react';
import { useApp } from '../hooks/useApp.jsx';
import { api } from '../services/api.js';
import { ConfirmDialog, Modal, PageHeader, Spinner, Badge } from '../components/ui.jsx';

export default function Settings() {
  const { toast } = useApp();
  const [users, setUsers] = useState([]);
  const [adminName, setAdminName] = useState('admin');
  const [form, setForm] = useState({ username: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [reset, setReset] = useState(null);
  const [delUser, setDelUser] = useState(null);
  const [step, setStep] = useState(0); // 0 none, 1 first confirm, 2 typed confirm
  const [typed, setTyped] = useState('');

  const load = useCallback(async () => {
    try { const d = await api('/api/users'); setUsers(d.users); setAdminName(d.adminUsername); } catch (e) { toast(e.message, 'error'); }
  }, [toast]);
  useEffect(() => { load(); }, [load]);

  const run = async (fn, ok) => {
    setBusy(true);
    try { await fn(); if (ok) toast(ok, 'success'); await load(); } catch (e) { toast(e.message, 'error'); } finally { setBusy(false); }
  };

  const clearAll = async () => {
    setBusy(true);
    try {
      const r = await api('/api/clear-all', { method: 'POST', body: { confirm: typed } });
      toast(`Cleared ${r.cleared} section tabs (headers kept)`, 'success');
      setStep(0); setTyped('');
    } catch (e) { toast(e.message, 'error'); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Settings" subtitle="Admin only" />

      <section className="card p-5">
        <h2 className="mb-1 text-lg font-semibold">Users</h2>
        <p className="mb-4 text-sm text-slate-500">Built-in admin: <b>{adminName}</b> (password comes from ADMIN_PASSWORD_HASH). Role changes can take up to 60 seconds to apply.</p>
        <form className="mb-4 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); run(async () => { await api('/api/users', { method: 'POST', body: form }); setForm({ username: '', password: '' }); }, 'User created'); }}>
          <div><label className="label">Username</label><input className="input" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} required /></div>
          <div><label className="label">Password (8+)</label><input type="password" className="input" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required minLength={8} /></div>
          <button className="btn btn-primary" disabled={busy}><UserPlus size={16} />Add user</button>
        </form>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px]">
            <thead className="border-b border-slate-200 dark:border-slate-800"><tr><th className="th">Username</th><th className="th">Role</th><th className="th">Status</th><th className="th">Created</th><th className="th" /></tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.username} className="border-b border-slate-100 dark:border-slate-800/70">
                  <td className="td font-medium">{u.username}</td><td className="td">{u.role}</td>
                  <td className="td"><Badge tone={u.active ? 'green' : 'red'}>{u.active ? 'Active' : 'Disabled'}</Badge></td><td className="td text-xs text-slate-500">{u.createdAt}</td>
                  <td className="td whitespace-nowrap">
                    <button className="rounded-lg p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800" title={u.active ? 'Disable' : 'Enable'} onClick={() => run(() => api('/api/users', { method: 'PATCH', body: { username: u.username, active: !u.active } }), u.active ? 'User disabled' : 'User enabled')}><Power size={15} /></button>
                    <button className="rounded-lg p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800" title="Reset password" onClick={() => setReset({ username: u.username, password: '' })}><KeyRound size={15} /></button>
                    <button className="rounded-lg p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/30" title="Delete" onClick={() => setDelUser(u)}><Trash2 size={15} /></button>
                  </td>
                </tr>
              ))}
              {!users.length && <tr><td colSpan={5} className="td py-6 text-center text-slate-400">No additional users</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-2xl border-2 border-red-300 bg-red-50/50 p-5 dark:border-red-900 dark:bg-red-950/20">
        <h2 className="mb-1 flex items-center gap-2 text-lg font-semibold text-red-700 dark:text-red-400"><ShieldAlert size={20} />Danger Zone</h2>
        <p className="mb-4 text-sm text-slate-600 dark:text-slate-300">Deletes every record from all 15 section tabs. Sheet names, header rows and other tabs are kept. An audit entry is written.</p>
        <button className="btn btn-danger" onClick={() => setStep(1)}>CLEAR ALL SECTION DATA</button>
      </section>

      <ConfirmDialog open={step === 1} danger title="Clear all section data?" confirmLabel="Continue" onCancel={() => setStep(0)} onConfirm={() => setStep(2)}
        message="This will permanently delete all records in all 15 section tabs. This cannot be undone." />
      <ConfirmDialog open={step === 2} danger busy={busy} title="Final confirmation" confirmLabel="Clear everything" confirmDisabled={typed !== 'CLEAR ALL'}
        onCancel={() => { setStep(0); setTyped(''); }} onConfirm={clearAll} message="Type CLEAR ALL to confirm.">
        <input className="input mt-3" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="CLEAR ALL" autoFocus />
      </ConfirmDialog>

      <Modal open={!!reset} onClose={() => setReset(null)} title={`Reset password · ${reset?.username}`}>
        {reset && <div className="space-y-3"><input type="password" className="input" placeholder="New password (8+)" value={reset.password} onChange={(e) => setReset({ ...reset, password: e.target.value })} />
          <div className="flex justify-end gap-2"><button className="btn btn-ghost" onClick={() => setReset(null)}>Cancel</button>
            <button className="btn btn-primary" disabled={busy || reset.password.length < 8} onClick={() => run(async () => { await api('/api/users', { method: 'PATCH', body: reset }); setReset(null); }, 'Password updated')}>{busy && <Spinner size={16} />}Update</button></div></div>}
      </Modal>
      <ConfirmDialog open={!!delUser} danger busy={busy} title="Delete user?" confirmLabel="Delete" onCancel={() => setDelUser(null)}
        onConfirm={() => run(async () => { await api(`/api/users?username=${encodeURIComponent(delUser.username)}`, { method: 'DELETE' }); setDelUser(null); }, 'User deleted')}
        message={delUser ? `Delete user “${delUser.username}”? Their imported records are kept.` : ''} />
    </div>
  );
}

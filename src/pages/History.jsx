import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { useApp } from '../hooks/useApp.jsx';
import { api, qs } from '../services/api.js';
import DatePicker from '../components/DatePicker.jsx';
import SearchableSelect from '../components/SearchableSelect.jsx';
import { Badge, PageHeader, Spinner } from '../components/ui.jsx';

export default function History() {
  const { user, meta, toast } = useApp();
  const nav = useNavigate();
  const [f, setF] = useState({ section: '', reportDate: '', importDate: '', user: '' });
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try { setList((await api(`/api/history?${qs(f)}`)).history); } catch (e) { toast(e.message, 'error'); } finally { setLoading(false); }
  }, [f, toast]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  return (
    <div>
      <PageHeader title="Import History" subtitle={user.role === 'admin' ? 'All imports' : 'Your imports'}>
        <button className="btn btn-ghost" onClick={load}><RefreshCw size={16} className={loading ? 'animate-spin' : ''} />Refresh</button>
      </PageHeader>
      <div className="card mb-4 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div><label className="label">Section</label><div className="flex gap-1"><div className="flex-1"><SearchableSelect options={meta.sections} value={f.section} onChange={(v) => set('section', v)} placeholder="All sections" /></div>{f.section && <button className="btn btn-ghost !px-3" onClick={() => set('section', '')}>×</button>}</div></div>
        <div><label className="label">Report date</label><DatePicker value={f.reportDate} onChange={(v) => set('reportDate', v)} clearable /></div>
        <div><label className="label">Import date</label><DatePicker value={f.importDate} onChange={(v) => set('importDate', v)} clearable /></div>
        {user.role === 'admin' && <div><label className="label">User</label><input className="input" value={f.user} onChange={(e) => set('user', e.target.value)} placeholder="Username" /></div>}
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[900px]">
          <thead className="border-b border-slate-200 dark:border-slate-800">
            <tr>{['Report Date', 'Import Timestamp', 'Section', 'Source file(s)', 'Images/Pages', 'Rows', 'Imported By', 'Processing', 'Save'].map((h) => <th key={h} className="th">{h}</th>)}</tr>
          </thead>
          <tbody>
            {list.map((h) => (
              <tr key={h.submissionId} className="cursor-pointer border-b border-slate-100 hover:bg-slate-50 dark:border-slate-800/70 dark:hover:bg-slate-800/40"
                onClick={() => nav(`/reports?section=${encodeURIComponent(h.section)}&submissionId=${h.submissionId}`)}>
                <td className="td font-medium">{h.reportDateDisplay}</td><td className="td whitespace-nowrap text-xs">{h.importTimestamp}</td><td className="td">{h.section}</td>
                <td className="td max-w-[220px] truncate text-xs" title={h.sourceFiles}>{h.sourceFiles}</td><td className="td text-right">{h.pages}</td><td className="td text-right">{h.rows}</td>
                <td className="td">{h.importedBy}</td><td className="td"><Badge tone="green">{h.processingStatus}</Badge></td>
                <td className="td"><Badge tone={h.saveStatus === 'Saved' ? 'green' : h.saveStatus === 'Failed' ? 'red' : 'amber'}>{h.saveStatus}</Badge></td>
              </tr>
            ))}
            {!list.length && <tr><td colSpan={9} className="td py-10 text-center text-slate-400">{loading ? <Spinner /> : 'No imports yet'}</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-slate-500">Click a row to open its imported records.</p>
    </div>
  );
}

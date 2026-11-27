import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowDown, ArrowUp, Download, Pencil, RefreshCw, Trash2, X } from 'lucide-react';
import { useApp } from '../hooks/useApp.jsx';
import { api, qs } from '../services/api.js';
import { recordsToCsv, downloadText } from '../utils/csv.js';
import DatePicker from '../components/DatePicker.jsx';
import SearchableSelect from '../components/SearchableSelect.jsx';
import { ConfirmDialog, Modal, PageHeader, Spinner, Badge } from '../components/ui.jsx';

const COLS = [
  ['reportDate', 'Report Date'], ['jobNo', 'Job No'], ['buyerName', 'Buyer'], ['customerName', 'Customer'],
  ['orderQty', 'Order Qty'], ['checkedQty', 'Checked Qty'], ['qcPassQty', 'QC Pass Qty'], ['defectQty', 'Defect Qty'],
  ['importedBy', 'Imported By'], ['importTimestamp', 'Imported At'],
];

export default function Reports() {
  const { user, meta, toast } = useApp();
  const [sp, setSp] = useSearchParams();
  const [section, setSection] = useState(sp.get('section') || meta.sections[0]);
  const [submissionId, setSubmissionId] = useState(sp.get('submissionId') || '');
  const [f, setF] = useState({ job: '', buyer: '', customer: '', dateFrom: '', dateTo: '' });
  const [sort, setSort] = useState({ by: '', dir: 'asc' });
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ records: [], total: 0, pageSize: 25 });
  const [loading, setLoading] = useState(false);
  const [edit, setEdit] = useState(null);
  const [del, setDel] = useState(null);
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);
  const isAdmin = user.role === 'admin';

  useEffect(() => { // sidebar section links change the query string
    const s = sp.get('section');
    if (s && meta.sections.includes(s)) setSection(s);
    setSubmissionId(sp.get('submissionId') || '');
    setPage(1);
  }, [sp, meta.sections]);

  const params = useCallback((extra = {}) => ({ section, ...f, submissionId, sortBy: sort.by, sortDir: sort.dir, ...extra }), [section, f, submissionId, sort]);

  const load = useCallback(async () => {
    const id = ++seq.current;
    setLoading(true);
    try {
      const d = await api(`/api/records?${qs(params({ page, pageSize: 25 }))}`);
      if (id === seq.current) setData(d);
    } catch (e) { toast(e.message, 'error'); } finally { if (id === seq.current) setLoading(false); }
  }, [params, page, toast]);

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  const setFilter = (k, v) => { setF((x) => ({ ...x, [k]: v })); setPage(1); };
  const toggleSort = (k) => { setSort((s) => (s.by === k ? { by: k, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { by: k, dir: 'asc' })); setPage(1); };

  async function exportCsv() {
    try {
      const d = await api(`/api/records?${qs(params({ all: 1 }))}`);
      downloadText(`${section.replace(/\s+/g, '_')}_report.csv`, recordsToCsv(d.records));
      toast(`Exported ${d.records.length} records`, 'success');
    } catch (e) { toast(e.message, 'error'); }
  }

  async function saveEdit() {
    setBusy(true);
    try {
      const { record, form } = edit;
      await api('/api/records', { method: 'PUT', body: { section, recordId: record.recordId, updates: form } });
      toast('Record updated', 'success'); setEdit(null); load();
    } catch (e) { toast(e.message, 'error'); } finally { setBusy(false); }
  }
  async function doDelete() {
    setBusy(true);
    try {
      await api(`/api/records?${qs({ section, recordId: del.recordId })}`, { method: 'DELETE' });
      toast('Record deleted', 'success'); setDel(null); load();
    } catch (e) { toast(e.message, 'error'); } finally { setBusy(false); }
  }

  const pages = Math.max(1, Math.ceil(data.total / (data.pageSize || 25)));

  return (
    <div>
      <PageHeader title="All Reports" subtitle={`${section} · ${data.total} record(s)`}>
        <button className="btn btn-ghost" onClick={load}><RefreshCw size={16} className={loading ? 'animate-spin' : ''} />Refresh</button>
        <button className="btn btn-primary" onClick={exportCsv}><Download size={16} />Export CSV</button>
      </PageHeader>

      <div className="card mb-4 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6">
        <div className="lg:col-span-1"><label className="label">Section</label><SearchableSelect options={meta.sections} value={section} onChange={(s) => { setSection(s); setPage(1); setSp({ section: s }); }} /></div>
        <div><label className="label">Job No</label><input className="input" value={f.job} onChange={(e) => setFilter('job', e.target.value)} placeholder="Search" /></div>
        <div><label className="label">Buyer</label><input className="input" value={f.buyer} onChange={(e) => setFilter('buyer', e.target.value)} placeholder="Search" /></div>
        <div><label className="label">Customer</label><input className="input" value={f.customer} onChange={(e) => setFilter('customer', e.target.value)} placeholder="Search" /></div>
        <div><label className="label">Date from</label><DatePicker value={f.dateFrom} onChange={(v) => setFilter('dateFrom', v)} clearable /></div>
        <div><label className="label">Date to</label><DatePicker value={f.dateTo} onChange={(v) => setFilter('dateTo', v)} clearable /></div>
        {submissionId && <div className="sm:col-span-2 lg:col-span-6"><Badge tone="blue">Showing one import <button onClick={() => setSp({ section })}><X size={12} /></button></Badge></div>}
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[900px]">
          <thead className="border-b border-slate-200 dark:border-slate-800">
            <tr>
              {COLS.map(([k, l]) => (
                <th key={k} className="th cursor-pointer select-none" onClick={() => toggleSort(k)}>
                  <span className="inline-flex items-center gap-1">{l}{sort.by === k && (sort.dir === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}</span>
                </th>
              ))}
              <th className="th">Source</th>{isAdmin && <th className="th" />}
            </tr>
          </thead>
          <tbody>
            {data.records.map((r) => (
              <tr key={r.recordId} className="border-b border-slate-100 hover:bg-slate-50 dark:border-slate-800/70 dark:hover:bg-slate-800/40">
                <td className="td font-medium">{r.reportDateDisplay}</td><td className="td">{r.jobNo}</td><td className="td">{r.buyerName}</td><td className="td">{r.customerName}</td>
                <td className="td text-right">{r.orderQty}</td><td className="td text-right">{r.checkedQty}</td><td className="td text-right">{r.qcPassQty}</td><td className="td text-right">{r.defectQty}</td>
                <td className="td">{r.importedBy}</td><td className="td whitespace-nowrap text-xs text-slate-500">{r.importTimestamp}</td>
                <td className="td max-w-[160px] truncate text-xs text-slate-500" title={r.sourceFile}>{r.sourceFile}{r.sourcePage ? ` · p${r.sourcePage}` : ''}</td>
                {isAdmin && (
                  <td className="td whitespace-nowrap">
                    <button className="rounded-lg p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800" onClick={() => setEdit({ record: r, form: { reportDate: r.reportDate, jobNo: r.jobNo, buyerName: r.buyerName, customerName: r.customerName, orderQty: r.orderQty, checkedQty: r.checkedQty, qcPassQty: r.qcPassQty, defectQty: r.defectQty } })}><Pencil size={15} /></button>
                    <button className="rounded-lg p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/30" onClick={() => setDel(r)}><Trash2 size={15} /></button>
                  </td>
                )}
              </tr>
            ))}
            {!data.records.length && <tr><td colSpan={13} className="td py-10 text-center text-slate-400">{loading ? <Spinner /> : 'No records found'}</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex items-center justify-between text-sm">
        <span className="text-slate-500">Page {page} of {pages}</span>
        <div className="flex gap-2">
          <button className="btn btn-ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
          <button className="btn btn-ghost" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      </div>

      <Modal open={!!edit} onClose={() => !busy && setEdit(null)} title={`Edit record · ${section}`}>
        {edit && (
          <div className="space-y-3">
            <div><label className="label">Report date</label><DatePicker value={edit.form.reportDate} onChange={(v) => setEdit({ ...edit, form: { ...edit.form, reportDate: v } })} /></div>
            {[['jobNo', 'Job No'], ['buyerName', 'Buyer Name'], ['customerName', 'Customer Name'], ['orderQty', 'Order Quantity'], ['checkedQty', 'Checked Quantity'], ['qcPassQty', 'QC Pass Quantity'], ['defectQty', 'Defect Quantity']].map(([k, l]) => (
              <div key={k}><label className="label">{l}</label><input className="input" value={edit.form[k]} onChange={(e) => setEdit({ ...edit, form: { ...edit.form, [k]: e.target.value } })} /></div>
            ))}
            <div className="flex justify-end gap-2"><button className="btn btn-ghost" onClick={() => setEdit(null)} disabled={busy}>Cancel</button><button className="btn btn-primary" onClick={saveEdit} disabled={busy}>{busy && <Spinner size={16} />}Save changes</button></div>
          </div>
        )}
      </Modal>
      <ConfirmDialog open={!!del} danger busy={busy} title="Delete this record?" confirmLabel="Delete" onCancel={() => setDel(null)} onConfirm={doDelete}
        message={del ? `Job No ${del.jobNo} (${del.reportDateDisplay}) will be permanently removed from the “${section}” sheet.` : ''} />
    </div>
  );
}

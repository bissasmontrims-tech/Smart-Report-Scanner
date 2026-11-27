import { useMemo } from 'react';
import { AlertTriangle, Plus, Trash2, Copy } from 'lucide-react';
import { NUM_FIELDS, rowProblems, toN } from '../utils/ocr.js';
import { Badge } from './ui.jsx';

const COLS = [
  ['jobNo', 'Job No'], ['buyerName', 'Buyer Name'], ['customerName', 'Customer Name'],
  ['orderQty', 'Order Quantity'], ['checkedQty', 'Checked Quantity'], ['qcPassQty', 'QC Pass Quantity'], ['defectQty', 'Defect Quantity'],
];

export default function ReviewTable({ rows, setRows }) {
  const dup = useMemo(() => {
    const m = {};
    rows.forEach((r) => { const k = r.jobNo.trim().toLowerCase(); if (k) m[k] = (m[k] || 0) + 1; });
    return m;
  }, [rows]);

  const edit = (id, f, v) => setRows((rs) => rs.map((r) => (r.id !== id ? r : {
    ...r, [f]: v, uncertain: r.uncertain.filter((x) => x !== f),
    buyerDitto: f === 'buyerName' ? false : r.buyerDitto, customerDitto: f === 'customerName' ? false : r.customerDitto,
  })));
  const add = () => setRows((rs) => [...rs, { id: crypto.randomUUID(), jobNo: '', buyerName: '', customerName: '', orderQty: '', checkedQty: '', qcPassQty: '', defectQty: '', uncertain: [], warnings: [], buyerDitto: false, customerDitto: false, confidence: null, sourceFile: 'Manual entry', sourcePage: '' }]);
  const del = (id) => setRows((rs) => rs.filter((r) => r.id !== id));

  const totals = NUM_FIELDS.map((f) => rows.reduce((s, r) => s + toN(r[f]), 0));
  const dupCount = Object.values(dup).filter((n) => n > 1).length;
  const mismatchCount = rows.filter((r) => rowProblems(r).mismatch).length;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
        <Badge tone="blue">{rows.length} rows</Badge>
        {dupCount > 0 && <Badge tone="amber"><Copy size={12} />{dupCount} duplicate Job No</Badge>}
        {mismatchCount > 0 && <Badge tone="amber"><AlertTriangle size={12} />{mismatchCount} QC+Defect ≠ Checked</Badge>}
        <button className="btn btn-ghost ml-auto !py-1.5" onClick={add}><Plus size={16} />Add row</button>
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[980px]">
          <thead className="border-b border-slate-200 dark:border-slate-800">
            <tr><th className="th">#</th>{COLS.map(([, l]) => <th key={l} className="th">{l}</th>)}<th className="th">Source</th><th className="th" /></tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const p = rowProblems(r);
              const isDup = dup[r.jobNo.trim().toLowerCase()] > 1;
              return (
                <tr key={r.id} className="border-b border-slate-100 align-top dark:border-slate-800/70">
                  <td className="td text-slate-400">{i + 1}</td>
                  {COLS.map(([f]) => {
                    const num = NUM_FIELDS.includes(f);
                    const bad = p.invalid.includes(f) || (f === 'jobNo' && p.missingJob);
                    const unsure = r.uncertain.includes(f);
                    const cls = bad ? 'ring-2 ring-red-500' : unsure ? 'ring-2 ring-amber-400 bg-amber-50 dark:bg-amber-900/20' : f === 'jobNo' && isDup ? 'ring-2 ring-amber-400' : '';
                    const ditto = (f === 'buyerName' && r.buyerDitto) || (f === 'customerName' && r.customerDitto);
                    return (
                      <td key={f} className="px-1.5 py-1.5">
                        <input className={`input !px-2 !py-1.5 ${num ? 'w-24 text-right' : f === 'jobNo' ? 'w-28' : 'w-40'} ${cls}`} inputMode={num ? 'numeric' : 'text'}
                          value={r[f] ?? ''} onChange={(e) => edit(r.id, f, e.target.value)} title={unsure ? 'Uncertain: please verify' : isDup && f === 'jobNo' ? 'Duplicate Job No' : ''} />
                        {ditto && <div className="mt-0.5 text-[10px] font-medium text-brand-600">〃 filled from ditto</div>}
                      </td>
                    );
                  })}
                  <td className="td text-xs text-slate-500">
                    <div className="max-w-[140px] truncate" title={r.sourceFile}>{r.sourceFile}</div>
                    {r.sourcePage !== '' && <div>page {r.sourcePage}</div>}
                    {r.confidence != null && <div className={r.confidence < 0.7 ? 'text-amber-600' : ''}>{Math.round(r.confidence * 100)}% conf.</div>}
                    {p.mismatch && <div className="mt-1 flex items-center gap-1 text-amber-600"><AlertTriangle size={12} />QC+Defect≠Checked</div>}
                    {r.warnings.map((w) => <div key={w} className="mt-1 flex gap-1 text-amber-600"><AlertTriangle size={12} className="mt-0.5 shrink-0" />{w}</div>)}
                  </td>
                  <td className="px-1.5 py-1.5"><button onClick={() => del(r.id)} className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600" title="Delete row"><Trash2 size={16} /></button></td>
                </tr>
              );
            })}
            {!rows.length && <tr><td colSpan={10} className="td py-8 text-center text-slate-400">No rows. Use “Add row”.</td></tr>}
          </tbody>
          <tfoot className="border-t border-slate-200 bg-slate-50 text-sm font-semibold dark:border-slate-800 dark:bg-slate-800/50">
            <tr><td className="td" colSpan={4}>Totals</td>{totals.map((t, i) => <td key={i} className="td text-right">{t.toLocaleString()}</td>)}<td colSpan={2} /></tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}

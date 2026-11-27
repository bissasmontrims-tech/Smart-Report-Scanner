import { useMemo, useRef, useState } from 'react';
import { Camera, CheckCircle2, FileText, ImagePlus, Loader2, RefreshCw, Save, Trash2, Upload, XCircle, Play, Ban, ArrowLeft, RotateCcw } from 'lucide-react';
import { useApp } from '../hooks/useApp.jsx';
import { api, uploadFile } from '../services/api.js';
import { compressImage } from '../utils/image.js';
import { isoToDisplay } from '../utils/date.js';
import { rowProblems } from '../utils/ocr.js';
import DatePicker from '../components/DatePicker.jsx';
import SearchableSelect from '../components/SearchableSelect.jsx';
import CameraModal from '../components/CameraModal.jsx';
import ReviewTable from '../components/ReviewTable.jsx';
import { ConfirmDialog, PageHeader, Spinner, Badge } from '../components/ui.jsx';

const uid = () => crypto.randomUUID();
const statusTone = { pending: 'slate', uploading: 'blue', uploaded: 'blue', processing: 'blue', done: 'green', failed: 'red' };

export default function Import() {
  const { meta, toast } = useApp();
  const cfg = meta.config;
  const [section, setSection] = useState('');
  const [reportDate, setReportDate] = useState('');
  const [items, setItemsState] = useState([]);
  const itemsRef = useRef([]);
  const [phase, setPhase] = useState('prepare'); // prepare | review | saved
  const [running, setRunning] = useState(false);
  const cancelRef = useRef(false);
  const [rows, setRows] = useState([]);
  const rowsSig = useRef('');
  const [submissionId, setSubmissionId] = useState(uid);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [result, setResult] = useState(null);
  const [camera, setCamera] = useState(null); // null | {mode:'add'} | {mode:'retake', id}
  const [confirmSave, setConfirmSave] = useState(false);
  const fileInput = useRef(null);
  const nativeCam = useRef(null);

  const setItems = (u) => setItemsState((prev) => { const n = typeof u === 'function' ? u(prev) : u; itemsRef.current = n; return n; });
  const patch = (id, p) => setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...p } : i)));

  const counts = useMemo(() => {
    const total = items.length;
    const done = items.filter((i) => i.status === 'done').length;
    const failed = items.filter((i) => i.status === 'failed').length;
    const uploaded = items.filter((i) => i.key).length;
    return { total, done, failed, uploaded, remaining: total - done - failed };
  }, [items]);
  const started = items.some((i) => i.status !== 'pending');

  async function addFiles(fileList) {
    const files = Array.from(fileList);
    let rejected = 0;
    const added = [];
    for (const f of files) {
      if (itemsRef.current.length + added.length >= cfg.maxFiles) { toast(`Limit of ${cfg.maxFiles} files per import reached`, 'error'); break; }
      if (!cfg.allowedTypes.includes(f.type)) { rejected++; continue; }
      const file = await compressImage(f);
      if (file.size > cfg.maxFileMB * 1024 * 1024) { toast(`${f.name} is larger than ${cfg.maxFileMB} MB`, 'error'); continue; }
      added.push({ id: uid(), file, name: file.name, type: file.type, preview: file.type.startsWith('image/') ? URL.createObjectURL(file) : null, status: 'pending', pct: 0, camera: f.name.startsWith('camera-') || false });
    }
    if (rejected) toast(`${rejected} file(s) skipped: only JPG, PNG, WEBP or PDF`, 'error');
    if (added.length) setItems((p) => [...p, ...added]);
  }

  async function handleCapture(file) {
    const f = await compressImage(file);
    if (camera?.mode === 'retake') {
      const old = itemsRef.current.find((i) => i.id === camera.id);
      if (old?.preview) URL.revokeObjectURL(old.preview);
      patch(camera.id, { file: f, name: f.name, type: f.type, preview: URL.createObjectURL(f), status: 'pending', key: undefined, error: '', pct: 0, camera: true });
    } else {
      setItems((p) => [...p, { id: uid(), file: f, name: f.name, type: f.type, preview: URL.createObjectURL(f), status: 'pending', pct: 0, camera: true }]);
    }
  }

  const remove = (id) => {
    const it = itemsRef.current.find((i) => i.id === id);
    if (it?.preview) URL.revokeObjectURL(it.preview);
    setItems((p) => p.filter((i) => i.id !== id));
  };

  async function runItem(item) {
    try {
      patch(item.id, { status: 'uploading', pct: 0, error: '' });
      let key = item.key;
      if (!key) {
        const { uploads } = await api('/api/uploads/create', { method: 'POST', body: { files: [{ name: item.file.name, type: item.file.type, size: item.file.size }] } });
        const u = uploads[0];
        await uploadFile(u.url, item.file, (pct) => patch(item.id, { pct }));
        const c = await api('/api/uploads/complete', { method: 'POST', body: { keys: [u.key] } });
        if (!c.results?.[0]?.ok) throw new Error('Upload could not be verified');
        key = u.key;
        patch(item.id, { key, status: 'uploaded' });
      }
      patch(item.id, { status: 'processing' });
      const out = await api('/api/extract', { method: 'POST', body: { key, name: item.file.name } });
      patch(item.id, { status: 'done', rows: out.rows, pages: out.pageCount });
    } catch (e) {
      patch(item.id, { status: 'failed', error: e.message });
    }
  }

  async function runAll() {
    if (!section) return toast('Select a report section first', 'error');
    if (!reportDate) return toast('Select the report date first', 'error');
    cancelRef.current = false;
    setRunning(true);
    const todo = itemsRef.current.filter((i) => i.status === 'pending' || i.status === 'failed');
    for (let i = 0; i < todo.length; i += cfg.batchSize) {
      if (cancelRef.current) break;
      await Promise.all(todo.slice(i, i + cfg.batchSize).map(runItem)); // a failed item never stops the others
    }
    setRunning(false);
    if (cancelRef.current) toast('Processing cancelled. Finished images are kept.', 'info');
  }

  function goReview() {
    const done = itemsRef.current.filter((i) => i.status === 'done');
    const sig = done.map((i) => i.id).join('|');
    if (sig !== rowsSig.current) {
      rowsSig.current = sig;
      setRows(done.flatMap((i) => i.rows.map((r) => ({
        ...r,
        orderQty: r.orderQty ?? '', checkedQty: r.checkedQty ?? '', qcPassQty: r.qcPassQty ?? '', defectQty: r.defectQty ?? '',
        sourceFile: i.name, sourcePage: r.page || 1,
      }))));
    }
    setSaveError('');
    setPhase('review');
  }

  const blockers = useMemo(() => {
    const out = [];
    if (!rows.length) out.push('There are no rows to save');
    if (rows.some((r) => rowProblems(r).missingJob)) out.push('Every row needs a Job No');
    if (rows.some((r) => rowProblems(r).invalid.length)) out.push('Quantities must be whole numbers');
    return out;
  }, [rows]);

  async function save() {
    setConfirmSave(false); setSaving(true); setSaveError('');
    try {
      const done = itemsRef.current.filter((i) => i.status === 'done');
      const out = await api('/api/save', {
        method: 'POST',
        body: {
          section, reportDate, submissionId,
          rows: rows.map((r) => ({ jobNo: r.jobNo, buyerName: r.buyerName, customerName: r.customerName, orderQty: r.orderQty, checkedQty: r.checkedQty, qcPassQty: r.qcPassQty, defectQty: r.defectQty, sourceFile: r.sourceFile, sourcePage: r.sourcePage })),
          sourceFiles: done.map((i) => i.name),
          pages: done.reduce((s, i) => s + (i.pages || 1), 0),
        },
      });
      setResult(out);
      setPhase('saved');
      toast(`Saved ${out.saved} records to ${out.section}`, 'success');
    } catch (e) {
      setSaveError(e.message);
      toast(e.message, 'error'); // same submission id => retrying is safe, no duplicates
    } finally { setSaving(false); }
  }

  function reset() {
    itemsRef.current.forEach((i) => i.preview && URL.revokeObjectURL(i.preview));
    setItems([]); setRows([]); rowsSig.current = ''; setResult(null); setSaveError('');
    setSubmissionId(uid()); setPhase('prepare');
  }

  const openCamera = () => (navigator.mediaDevices?.getUserMedia ? setCamera({ mode: 'add' }) : nativeCam.current?.click());

  /* ---------- SAVED ---------- */
  if (phase === 'saved') {
    return (
      <div className="mx-auto max-w-lg">
        <div className="card p-8 text-center">
          <CheckCircle2 size={56} className="mx-auto text-emerald-500" />
          <h2 className="mt-3 text-xl font-bold">{result.duplicate ? 'Already saved' : 'Saved to Google Sheets'}</h2>
          <dl className="mt-4 space-y-1 text-sm">
            <div className="flex justify-between"><dt className="text-slate-500">Section</dt><dd className="font-semibold">{result.section}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Report date</dt><dd className="font-semibold">{result.reportDateDisplay}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Records saved</dt><dd className="font-semibold">{result.saved}</dd></div>
          </dl>
          <button className="btn btn-primary mt-6" onClick={reset}><RotateCcw size={16} />Start new import</button>
        </div>
      </div>
    );
  }

  /* ---------- REVIEW ---------- */
  if (phase === 'review') {
    return (
      <div>
        <PageHeader title="Review extracted data" subtitle="Check every value. Nothing is saved until you confirm.">
          <button className="btn btn-ghost" onClick={() => setPhase('prepare')} disabled={saving}><ArrowLeft size={16} />Back to files</button>
        </PageHeader>
        <div className="card mb-4 flex flex-wrap items-center gap-x-8 gap-y-2 p-4 text-sm">
          <div><span className="text-slate-500">Section: </span><b>{section}</b></div>
          <div><span className="text-slate-500">Report date: </span><b>{isoToDisplay(reportDate)}</b></div>
          <div><span className="text-slate-500">Files: </span><b>{counts.done}</b></div>
          {counts.failed > 0 && <Badge tone="red">{counts.failed} failed image(s) not included</Badge>}
        </div>
        <ReviewTable rows={rows} setRows={setRows} />
        {saveError && <div className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-900/30 dark:text-red-300">Save failed: {saveError}. You can safely press Save again; rows are never duplicated.</div>}
        {blockers.length > 0 && <div className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">{blockers.join(' · ')}</div>}
        <div className="mt-5 flex justify-end">
          <button className="btn btn-primary" disabled={saving || blockers.length > 0} onClick={() => setConfirmSave(true)}>{saving ? <Spinner size={16} /> : <Save size={16} />}Save to Google Sheets</button>
        </div>
        <ConfirmDialog open={confirmSave} title="Save to Google Sheets?" confirmLabel="Save" onConfirm={save} onCancel={() => setConfirmSave(false)}
          message={`Save ${rows.length} record(s) to “${section}” with report date ${isoToDisplay(reportDate)}? Rows are appended after existing data.`} />
      </div>
    );
  }

  /* ---------- PREPARE / PROCESS ---------- */
  const pct = counts.total ? Math.round(((counts.done + counts.failed) / counts.total) * 100) : 0;
  const upPct = counts.total ? Math.round((counts.uploaded / counts.total) * 100) : 0;
  const pendingOrFailed = items.some((i) => i.status === 'pending' || i.status === 'failed');

  return (
    <div>
      <PageHeader title="Import Report" subtitle="Select section and date, add photos or PDFs, then process with AI." />
      <div className="grid gap-4 md:grid-cols-2">
        <div className="card p-4"><label className="label">1 · Report section</label><SearchableSelect options={meta.sections} value={section} onChange={setSection} placeholder="Select section" disabled={running} /></div>
        <div className="card p-4"><label className="label">2 · Report date (DD/MM/YY)</label><DatePicker value={reportDate} onChange={setReportDate} disabled={running} /></div>
      </div>

      <div className="card mt-4 p-4">
        <label className="label">3 · Capture or upload</label>
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-primary" onClick={openCamera} disabled={running}><Camera size={16} />Take photos</button>
          <button className="btn btn-ghost" onClick={() => fileInput.current.click()} disabled={running}><ImagePlus size={16} />Gallery / PDF</button>
          <input ref={fileInput} type="file" hidden multiple accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
          <input ref={nativeCam} type="file" hidden accept="image/*" capture="environment" onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
        </div>
        <p className="mt-2 text-xs text-slate-500">JPG, PNG, WEBP, PDF · up to {cfg.maxFiles} files per import · {cfg.maxFileMB} MB each · processed {cfg.batchSize} at a time</p>

        {items.length > 0 && (
          <>
            <div className="mt-4 text-sm font-semibold">4 · {items.length} file(s) selected</div>
            <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {items.map((it, n) => (
                <div key={it.id} className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
                  <div className="relative flex h-28 items-center justify-center bg-slate-100 dark:bg-slate-800">
                    {it.preview ? <img src={it.preview} alt={it.name} className="h-full w-full object-cover" /> : <FileText size={36} className="text-slate-400" />}
                    <span className="absolute left-1 top-1 rounded bg-black/60 px-1.5 text-[10px] text-white">{n + 1}</span>
                    {(it.status === 'uploading' || it.status === 'processing') && <div className="absolute inset-0 flex items-center justify-center bg-black/40"><Loader2 className="animate-spin text-white" /></div>}
                  </div>
                  <div className="space-y-1 p-2">
                    <div className="truncate text-xs" title={it.name}>{it.name}</div>
                    <Badge tone={statusTone[it.status]}>{it.status === 'uploading' ? `uploading ${it.pct}%` : it.status}{it.status === 'done' ? ` · ${it.rows.length} rows` : ''}</Badge>
                    {it.error && <div className="text-[11px] text-red-600">{it.error}</div>}
                    {!running && (
                      <div className="flex gap-1">
                        {it.camera && it.type.startsWith('image/') && <button className="btn btn-ghost !px-2 !py-1 text-xs" onClick={() => setCamera({ mode: 'retake', id: it.id })}><RefreshCw size={12} />Retake</button>}
                        <button className="btn btn-ghost !px-2 !py-1 text-xs" onClick={() => remove(it.id)}><Trash2 size={12} />Remove</button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {started && (
        <div className="card mt-4 p-4">
          <div className="mb-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-5">
            <div>Total images: <b>{counts.total}</b></div>
            <div>Uploaded: <b>{counts.uploaded}/{counts.total}</b></div>
            <div>Processed: <b>{counts.done}/{counts.total}</b></div>
            <div className={counts.failed ? 'text-red-600' : ''}>Failed: <b>{counts.failed}</b></div>
            <div>Remaining: <b>{counts.remaining}</b></div>
          </div>
          <div className="space-y-2 text-xs">
            <div><div className="mb-1 flex justify-between"><span>Upload</span><span>{upPct}%</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className="h-full bg-brand-400 transition-all" style={{ width: `${upPct}%` }} /></div></div>
            <div><div className="mb-1 flex justify-between"><span>OCR overall</span><span>{pct}%</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className="h-full bg-brand-800 transition-all dark:bg-brand-500" style={{ width: `${pct}%` }} /></div></div>
          </div>
        </div>
      )}

      <div className="mt-5 flex flex-wrap justify-end gap-2">
        {running && <button className="btn btn-ghost" onClick={() => { cancelRef.current = true; }}><Ban size={16} />Cancel</button>}
        {!running && counts.failed > 0 && <button className="btn btn-ghost" onClick={runAll}><RefreshCw size={16} />Retry failed ({counts.failed})</button>}
        {!running && counts.done > 0 && <button className="btn btn-ghost" onClick={goReview}>Review extracted data</button>}
        <button className="btn btn-primary" disabled={running || !items.length || !pendingOrFailed || !section || !reportDate} onClick={runAll}>
          {running ? <Spinner size={16} /> : started ? <Upload size={16} /> : <Play size={16} />}{running ? 'Processing…' : started ? 'Process remaining' : 'Process with AI'}
        </button>
      </div>
      {(!section || !reportDate) && items.length > 0 && <p className="mt-2 text-right text-xs text-amber-600">Select a section and a report date to enable processing.</p>}

      {camera && <CameraModal single={camera.mode === 'retake'} onCapture={handleCapture} onClose={() => setCamera(null)} />}
    </div>
  );
}

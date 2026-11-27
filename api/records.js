import { wrap, bad, HttpError } from './_lib/http.js';
import { SECTIONS, isIsoDate, isoToSerial, isoToDisplay, normalizeDate } from './_lib/config.js';
import { getValues, updateValues, deleteRow, audit } from './_lib/sheets.js';

const QTY = ['orderQty', 'checkedQty', 'qcPassQty', 'defectQty'];
const s = (v) => (v == null ? '' : String(v));
const n = (v) => (v === '' || v == null ? '' : Number(v));

function toRecord(section, r, rowNumber) {
  const row = [...r];
  while (row.length < 14) row.push('');
  const date = normalizeDate(row[0]);
  return {
    section, rowNumber,
    recordId: s(row[12]) || `row-${rowNumber}`,
    reportDate: date, reportDateDisplay: isoToDisplay(date),
    importTimestamp: s(row[1]), jobNo: s(row[2]), buyerName: s(row[3]), customerName: s(row[4]),
    orderQty: n(row[5]), checkedQty: n(row[6]), qcPassQty: n(row[7]), defectQty: n(row[8]),
    importedBy: s(row[9]), sourceFile: s(row[10]), sourcePage: s(row[11]), submissionId: s(row[13]),
  };
}

async function loadAll(section) {
  const rows = await getValues(section, 'A2:N');
  return rows.map((r, i) => toRecord(section, r, i + 2)).filter((r) => r.jobNo || r.buyerName || r.customerName || r.reportDate);
}

function checkSection(v) {
  if (!SECTIONS.includes(v)) throw bad('Invalid section');
  return v;
}

async function findRecord(section, recordId) {
  const all = await loadAll(section);
  const rec = all.find((r) => r.recordId === recordId);
  if (!rec) throw new HttpError(404, 'Record not found (it may have been changed or deleted)');
  return rec;
}

export default wrap(async (req, res) => {
  if (req.method === 'GET') {
    const section = checkSection(req.query.section);
    let list = await loadAll(section);
    if (req.user.role !== 'admin') list = list.filter((r) => r.importedBy === req.user.username);
    const lc = (v) => String(v || '').trim().toLowerCase();
    const { job, buyer, customer, dateFrom, dateTo, submissionId, sortBy, sortDir } = req.query;
    if (lc(job)) list = list.filter((r) => r.jobNo.toLowerCase().includes(lc(job)));
    if (lc(buyer)) list = list.filter((r) => r.buyerName.toLowerCase().includes(lc(buyer)));
    if (lc(customer)) list = list.filter((r) => r.customerName.toLowerCase().includes(lc(customer)));
    if (dateFrom) list = list.filter((r) => r.reportDate >= dateFrom);
    if (dateTo) list = list.filter((r) => r.reportDate && r.reportDate <= dateTo);
    if (submissionId) list = list.filter((r) => r.submissionId === submissionId);
    const keys = ['reportDate', 'importTimestamp', 'jobNo', 'buyerName', 'customerName', ...QTY, 'importedBy'];
    if (keys.includes(sortBy)) {
      const dir = sortDir === 'desc' ? -1 : 1;
      list = [...list].sort((a, b) => {
        const x = a[sortBy], y = b[sortBy];
        if (typeof x === 'number' && typeof y === 'number') return (x - y) * dir;
        return String(x).localeCompare(String(y), undefined, { numeric: true }) * dir;
      });
    } // default = append order, exactly as stored
    const total = list.length;
    if (req.query.all === '1') return res.json({ records: list.slice(0, 20000), total, page: 1, pageSize: total });
    const pageSize = Math.min(200, Math.max(5, Number(req.query.pageSize) || 25));
    const pages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(pages, Math.max(1, Number(req.query.page) || 1));
    return res.json({ records: list.slice((page - 1) * pageSize, page * pageSize), total, page, pageSize });
  }

  if (req.user.role !== 'admin') throw new HttpError(403, 'Admin access required');

  if (req.method === 'PUT') {
    const { section, recordId, updates } = req.body || {};
    checkSection(section);
    if (!recordId || typeof updates !== 'object') throw bad('Invalid request');
    const rec = await findRecord(section, recordId);
    const next = { ...rec };
    if ('reportDate' in updates) {
      if (!isIsoDate(updates.reportDate)) throw bad('Invalid report date');
      next.reportDate = updates.reportDate;
    }
    for (const f of ['jobNo', 'buyerName', 'customerName']) if (f in updates) next[f] = String(updates[f] ?? '').trim().slice(0, 200);
    if (!next.jobNo) throw bad('Job No is required');
    for (const f of QTY) {
      if (!(f in updates)) continue;
      const v = updates[f];
      if (v === '' || v == null) next[f] = '';
      else if (/^\d{1,9}$/.test(String(v).trim())) next[f] = Number(v);
      else throw bad(`${f} must be a whole number`);
    }
    await updateValues(section, `A${rec.rowNumber}:N${rec.rowNumber}`, [[
      isoToSerial(next.reportDate), next.importTimestamp, next.jobNo, next.buyerName, next.customerName,
      next.orderQty, next.checkedQty, next.qcPassQty, next.defectQty, next.importedBy, next.sourceFile, next.sourcePage,
      rec.recordId.startsWith('row-') ? '' : rec.recordId, next.submissionId,
    ]]);
    await audit(req.user.username, 'record-edit', { section, recordId, before: rec, after: updates });
    return res.json({ ok: true });
  }

  if (req.method === 'DELETE') {
    const section = checkSection(req.query.section || req.body?.section);
    const recordId = req.query.recordId || req.body?.recordId;
    if (!recordId) throw bad('recordId required');
    const rec = await findRecord(section, recordId);
    await deleteRow(section, rec.rowNumber);
    await audit(req.user.username, 'record-delete', { section, record: rec });
    return res.json({ ok: true });
  }
  throw new HttpError(405, 'Method not allowed');
});

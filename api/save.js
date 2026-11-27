import crypto from 'node:crypto';
import { wrap, bad, HttpError } from './_lib/http.js';
import { SECTIONS, isIsoDate, isoToSerial, isoToDisplay, nowStamp } from './_lib/config.js';
import { getValues, appendValues, updateValues, audit } from './_lib/sheets.js';

const inflight = new Set();
const QTY = ['orderQty', 'checkedQty', 'qcPassQty', 'defectQty'];
const txt = (v, max = 200) => String(v ?? '').trim().slice(0, max);

export default wrap(async (req, res) => {
  if (req.method !== 'POST') throw new HttpError(405, 'Method not allowed');
  const { section, reportDate, submissionId, rows, sourceFiles, pages } = req.body || {};
  if (!SECTIONS.includes(section)) throw bad('Invalid section');
  if (!isIsoDate(reportDate)) throw bad('A valid report date is required');
  if (!/^[0-9a-f-]{20,64}$/i.test(String(submissionId || ''))) throw bad('Invalid submission id');
  if (!Array.isArray(rows) || !rows.length) throw bad('No rows to save');
  if (rows.length > 3000) throw bad('Too many rows in one import (max 3000)');

  const stamp = nowStamp();
  const values = rows.map((r, i) => {
    const jobNo = txt(r.jobNo, 60);
    if (!jobNo) throw bad(`Row ${i + 1}: Job No is required`);
    const q = QTY.map((f) => {
      const v = r[f];
      if (v === '' || v == null) return '';
      if (!/^\d{1,9}$/.test(String(v).trim())) throw bad(`Row ${i + 1}: ${f} must be a whole number`);
      return Number(v);
    });
    return [
      isoToSerial(reportDate), stamp, jobNo, txt(r.buyerName), txt(r.customerName), ...q,
      req.user.username, txt(r.sourceFile, 120), r.sourcePage === '' || r.sourcePage == null ? '' : txt(r.sourcePage, 10),
      crypto.randomUUID(), submissionId,
    ];
  });

  if (inflight.has(submissionId)) throw new HttpError(409, 'This import is already being saved');
  inflight.add(submissionId);
  try {
    // idempotency: look the submission up in _History
    const hist = await getValues('_History', 'A2:J');
    const idx = hist.findIndex((h) => h[0] === submissionId);
    if (idx >= 0 && hist[idx][9] === 'Saved') {
      return res.json({ ok: true, duplicate: true, saved: Number(hist[idx][6]) || values.length, section, reportDate, reportDateDisplay: isoToDisplay(reportDate) });
    }
    let histRow = idx >= 0 ? idx + 2 : null;
    if (histRow) {
      // earlier attempt did not finish: were rows already written?
      const ids = await getValues(section, 'N2:N');
      const already = ids.filter((c) => c[0] === submissionId).length;
      if (already > 0) {
        await updateValues('_History', `I${histRow}:J${histRow}`, [['Completed', 'Saved']]);
        return res.json({ ok: true, duplicate: true, saved: already, section, reportDate, reportDateDisplay: isoToDisplay(reportDate) });
      }
    } else {
      histRow = await appendValues('_History', [[
        submissionId, isoToSerial(reportDate), stamp, section,
        (Array.isArray(sourceFiles) ? sourceFiles : []).map((f) => txt(f, 80)).join(', ').slice(0, 1000),
        Number(pages) || (Array.isArray(sourceFiles) ? sourceFiles.length : 0), values.length, req.user.username, 'Completed', 'Saving',
      ]]);
    }
    try {
      await appendValues(section, values); // append-only, always after existing rows
    } catch (e) {
      if (histRow) await updateValues('_History', `J${histRow}`, [['Failed']]).catch(() => {});
      throw e;
    }
    if (histRow) await updateValues('_History', `G${histRow}:J${histRow}`, [[values.length, req.user.username, 'Completed', 'Saved']]).catch(() => {});
    res.json({ ok: true, duplicate: false, saved: values.length, section, reportDate, reportDateDisplay: isoToDisplay(reportDate) });
    await audit(req.user.username, 'import-save', { section, reportDate, rows: values.length, submissionId });
  } finally {
    inflight.delete(submissionId);
  }
});

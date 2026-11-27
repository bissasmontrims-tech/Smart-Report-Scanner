import crypto from 'node:crypto';
import { PDFDocument } from 'pdf-lib';
import { wrap, bad, HttpError } from './_lib/http.js';
import { getConfig } from './_lib/config.js';
import { getObjectBytes, storageConfigured } from './_lib/storage.js';
import { ocr } from './_lib/gemini.js';
import { safeUser } from './uploads.js';

function detectMime(b) {
  if (b[0] === 0xff && b[1] === 0xd8) return 'image/jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp';
  if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return 'application/pdf';
  return null;
}

async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); }
  }));
  return out;
}

const toInt = (v) => (Number.isInteger(v) && v >= 0 ? v : null);
const clean = (v) => (typeof v === 'string' ? v.trim().slice(0, 200) : '');

// Ditto handling: only Buyer and Customer, only within this one file, never across imports.
function resolveDitto(rows) {
  let prevBuyer = '';
  let prevCust = '';
  return rows.map((r) => {
    const warnings = [];
    let buyerName = clean(r.buyerName);
    let customerName = clean(r.customerName);
    let buyerDitto = false;
    let customerDitto = false;
    if (r.buyerDitto && !buyerName) {
      if (prevBuyer) { buyerName = prevBuyer; buyerDitto = true; } else warnings.push('Buyer ditto mark found but no previous Buyer Name exists');
    } else if (buyerName) prevBuyer = buyerName;
    if (r.customerDitto && !customerName) {
      if (prevCust) { customerName = prevCust; customerDitto = true; } else warnings.push('Customer ditto mark found but no previous Customer Name exists');
    } else if (customerName) prevCust = customerName;
    const uncertain = Array.isArray(r.uncertain) ? r.uncertain.filter((x) => typeof x === 'string') : [];
    return {
      id: crypto.randomUUID(),
      page: Number.isInteger(r.page) && r.page > 0 ? r.page : 1,
      jobNo: clean(r.jobNo),
      buyerName, customerName, buyerDitto, customerDitto,
      orderQty: toInt(r.orderQty), checkedQty: toInt(r.checkedQty), qcPassQty: toInt(r.qcPassQty), defectQty: toInt(r.defectQty),
      uncertain, warnings,
      confidence: typeof r.confidence === 'number' ? Math.max(0, Math.min(1, r.confidence)) : null,
    };
  });
}

export default wrap(async (req, res) => {
  const cfg = getConfig();
  if (req.method === 'GET') {
    // /api/extract/status
    return res.json({
      ok: true,
      geminiConfigured: !!process.env.GEMINI_API_KEY,
      storageConfigured: storageConfigured(),
      batchSize: cfg.batchSize,
    });
  }
  if (req.method !== 'POST') throw new HttpError(405, 'Method not allowed');

  const key = req.body?.key;
  if (typeof key !== 'string' || !key.startsWith(`uploads/${safeUser(req.user.username)}/`)) throw new HttpError(403, 'Invalid upload key');

  const bytes = await getObjectBytes(key);
  if (bytes.length > cfg.maxFileMB * 1024 * 1024) throw bad('File too large');
  const mime = detectMime(bytes);
  if (!mime) throw bad('Unsupported or corrupted file');

  let found = [];
  let pageCount = 1;
  if (mime === 'application/pdf') {
    let src;
    try { src = await PDFDocument.load(bytes, { ignoreEncryption: true }); } catch { throw bad('Could not read PDF'); }
    pageCount = src.getPageCount();
    if (pageCount > cfg.maxPdfPages) throw bad(`PDF has ${pageCount} pages (max ${cfg.maxPdfPages}). Split it and upload again.`);
    const chunks = [];
    for (let s = 0; s < pageCount; s += cfg.pdfPagesPerCall) {
      const d = await PDFDocument.create();
      const idx = Array.from({ length: Math.min(cfg.pdfPagesPerCall, pageCount - s) }, (_, i) => s + i);
      (await d.copyPages(src, idx)).forEach((p) => d.addPage(p));
      chunks.push({ bytes: await d.save(), offset: s, count: idx.length });
    }
    const parts = await mapLimit(chunks, 3, async (c) => {
      const rows = await ocr(c.bytes, 'application/pdf', c.count);
      return rows.map((r) => ({ ...r, page: Math.min(c.count, Math.max(1, r.page || 1)) + c.offset }));
    });
    found = parts.flat();
  } else {
    found = await ocr(bytes, mime, 1);
  }

  found = found.filter((r) => clean(r.jobNo) || [r.orderQty, r.checkedQty, r.qcPassQty, r.defectQty].some((v) => v != null));
  found.sort((a, b) => (a.page || 1) - (b.page || 1)); // stable: keeps reading order within a page
  res.json({ rows: resolveDitto(found), pageCount });
});

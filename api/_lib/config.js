export const SECTIONS = [
  'Carton', 'Offset', 'Poly', 'Narrow PCS', 'Narrow Yds', 'RFID', 'SCREEN Print', 'PFL',
  'Sewing', 'YD', 'Woven', 'Heatprint', 'Thermal', 'PVC', 'Rubber Patch',
];

// 12 required columns + 2 technical columns (Record ID, Submission ID) used for safe edit/delete/retry.
export const HEADERS = [
  'Report Date', 'Import Timestamp', 'Job No', 'Buyer Name', 'Customer Name', 'Order Quantity',
  'Checked Quantity', 'QC Pass Quantity', 'Defect Quantity', 'Imported By', 'Source File',
  'Source Page', 'Record ID', 'Submission ID',
];

export const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

export const int = (v, d) => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) && n > 0 ? n : d;
};

export const getConfig = () => ({
  batchSize: int(process.env.OCR_BATCH_SIZE, 1),
  maxFileMB: int(process.env.MAX_FILE_MB, 20),
  maxFiles: int(process.env.MAX_FILES_PER_IMPORT, 100),
  pdfPagesPerCall: int(process.env.PDF_PAGES_PER_CALL, 4),
  maxPdfPages: int(process.env.MAX_PDF_PAGES, 40),
  allowedTypes: ALLOWED_TYPES,
});

export const nowStamp = () =>
  new Intl.DateTimeFormat('sv-SE', {
    timeZone: process.env.TIMEZONE || 'Asia/Dhaka',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).format(new Date()); // "2026-11-27 14:05:09"

// ---- date helpers (no timezone involved: pure calendar arithmetic) ----
export const isIsoDate = (s) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d && y >= 2000 && y <= 2099;
};
const EPOCH = Date.UTC(1899, 11, 30);
export const isoToSerial = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - EPOCH) / 86400000);
};
export const serialToIso = (n) => new Date(EPOCH + Math.round(n) * 86400000).toISOString().slice(0, 10);
export const isoToDisplay = (iso) => (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(2, 4)}` : '');
export const normalizeDate = (v) => {
  if (typeof v === 'number') return serialToIso(v);
  const s = String(v || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{2})\/(\d{2})\/(\d{2})$/);
  return m ? `20${m[3]}-${m[2]}-${m[1]}` : '';
};

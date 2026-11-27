// All dates are handled as plain "YYYY-MM-DD" strings: no Date objects, so no timezone shifting.
export const pad = (n) => String(n).padStart(2, '0');
export const isoToDisplay = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(iso || '') ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(2, 4)}` : '');
export const makeIso = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`; // m is 0-based
export const parseIso = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return { y, m: m - 1, d };
};
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
